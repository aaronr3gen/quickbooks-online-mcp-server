import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DatabaseSync } from "node:sqlite";
import {
  MasterDataApprovalRecord,
  MasterDataDraftRecord,
  MasterDataRejectionRecord,
} from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function defaultDbPath(): string {
  const url = process.env.DATABASE_URL || "file:./data/journal-workflow.sqlite";
  if (url.startsWith("file:")) return path.resolve(url.slice("file:".length));
  return path.join(__dirname, "..", "..", "data", "journal-workflow.sqlite");
}

export class MasterDataStore {
  private readonly db: DatabaseSync;

  constructor(filePath = defaultDbPath()) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.migrate();
  }

  upsertDraft(draft: MasterDataDraftRecord, versionEvent?: { draftId: string; version: number; at: string; diff: unknown }): void {
    this.db.prepare(`
      INSERT INTO master_data_drafts (
        draft_id, entity_type, draft_type, version, status,
        input_json, validation_json, qbo_payload_json,
        created_at, updated_at,
        original_qbo_id, original_snapshot_json, edit_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(draft_id) DO UPDATE SET
        entity_type            = excluded.entity_type,
        draft_type             = excluded.draft_type,
        version                = excluded.version,
        status                 = excluded.status,
        input_json             = excluded.input_json,
        validation_json        = excluded.validation_json,
        qbo_payload_json       = excluded.qbo_payload_json,
        updated_at             = excluded.updated_at,
        original_qbo_id        = excluded.original_qbo_id,
        original_snapshot_json = excluded.original_snapshot_json,
        edit_reason            = excluded.edit_reason
    `).run(
      draft.draftId,
      draft.entityType,
      draft.draftType,
      draft.version,
      draft.status,
      JSON.stringify(draft.input),
      JSON.stringify(draft.validation),
      JSON.stringify(draft.qboPayload),
      draft.createdAt,
      draft.updatedAt,
      draft.originalQboId ?? null,
      draft.originalSnapshot != null ? JSON.stringify(draft.originalSnapshot) : null,
      draft.editReason ?? null,
    );

    if (versionEvent) {
      this.db.prepare(`
        INSERT INTO master_data_draft_versions (draft_id, version, diff_json, created_at)
        VALUES (?, ?, ?, ?)
      `).run(versionEvent.draftId, versionEvent.version, JSON.stringify(versionEvent.diff), versionEvent.at);
    }
  }

  getDraft(draftId: string): MasterDataDraftRecord | undefined {
    const row = this.db.prepare("SELECT * FROM master_data_drafts WHERE draft_id = ?").get(draftId) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    return {
      draftId:            row.draft_id as string,
      entityType:         row.entity_type as MasterDataDraftRecord["entityType"],
      draftType:          row.draft_type as MasterDataDraftRecord["draftType"],
      version:            row.version as number,
      status:             row.status as MasterDataDraftRecord["status"],
      input:              JSON.parse(row.input_json as string),
      validation:         JSON.parse(row.validation_json as string),
      qboPayload:         JSON.parse(row.qbo_payload_json as string),
      createdAt:          row.created_at as string,
      updatedAt:          row.updated_at as string,
      originalQboId:      row.original_qbo_id as string | undefined,
      originalSnapshot:   row.original_snapshot_json ? JSON.parse(row.original_snapshot_json as string) : undefined,
      editReason:         row.edit_reason as string | undefined,
    };
  }

  addApproval(approval: MasterDataApprovalRecord): void {
    this.db.prepare(`
      INSERT INTO master_data_approvals (
        draft_id, approved_by, approval_note, approved_at,
        draft_version, payload_hash, source, approval_action
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(draft_id) DO UPDATE SET
        approved_by    = excluded.approved_by,
        approval_note  = excluded.approval_note,
        approved_at    = excluded.approved_at,
        draft_version  = excluded.draft_version,
        payload_hash   = excluded.payload_hash,
        source         = excluded.source,
        approval_action = excluded.approval_action
    `).run(
      approval.draftId,
      approval.approvedBy,
      approval.approvalNote ?? null,
      approval.approvedAt,
      approval.draftVersion,
      approval.payloadHash,
      approval.source,
      approval.approvalAction,
    );
    this.addAudit({ type: "master_data.approved", at: approval.approvedAt, draftId: approval.draftId, actor: approval.approvedBy });
  }

  getApproval(draftId: string): MasterDataApprovalRecord | undefined {
    const row = this.db.prepare("SELECT * FROM master_data_approvals WHERE draft_id = ?").get(draftId) as Record<string, unknown> | undefined;
    if (!row) return undefined;
    return {
      draftId:        row.draft_id as string,
      approvedBy:     row.approved_by as string,
      approvalNote:   row.approval_note as string | undefined,
      approvedAt:     row.approved_at as string,
      draftVersion:   row.draft_version as number,
      payloadHash:    row.payload_hash as string,
      source:         row.source as string,
      approvalAction: row.approval_action as "approved",
    };
  }

  addRejection(rejection: MasterDataRejectionRecord): void {
    this.db.prepare(`
      INSERT INTO master_data_rejections (
        draft_id, rejected_by, rejection_reason, rejected_at, draft_version
      ) VALUES (?, ?, ?, ?, ?)
    `).run(
      rejection.draftId,
      rejection.rejectedBy,
      rejection.rejectionReason ?? null,
      rejection.rejectedAt,
      rejection.draftVersion,
    );
    this.addAudit({ type: "master_data.rejected", at: rejection.rejectedAt, draftId: rejection.draftId, actor: rejection.rejectedBy });
  }

  addPosting(posting: Record<string, unknown>): void {
    this.db.prepare(`
      INSERT INTO master_data_postings (
        draft_id, entity_type, qbo_id, sync_token,
        request_payload_json, response_payload_json, posted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      (posting.draftId as string | null | undefined) ?? null,
      (posting.entityType as string | null | undefined) ?? null,
      (posting.qboId as string | null | undefined) ?? null,
      (posting.syncToken as string | null | undefined) ?? null,
      JSON.stringify(posting.requestPayload ?? {}),
      JSON.stringify(posting.responsePayload ?? {}),
      posting.timestamp as string,
    );
    this.addAudit({ type: posting.type ?? "master_data.posted", at: posting.timestamp, payload: posting });
  }

  addAudit(event: Record<string, unknown>): void {
    this.db.prepare(`
      INSERT INTO audit_events (event_type, actor, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(
      event.type as string,
      (event.actor as string | null | undefined) ?? null,
      JSON.stringify(event),
      (event.at as string | undefined) ?? new Date().toISOString(),
    );
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS master_data_drafts (
        draft_id               TEXT PRIMARY KEY,
        entity_type            TEXT NOT NULL,
        draft_type             TEXT NOT NULL,
        version                INTEGER NOT NULL,
        status                 TEXT NOT NULL,
        input_json             TEXT NOT NULL,
        validation_json        TEXT NOT NULL,
        qbo_payload_json       TEXT NOT NULL,
        created_at             TEXT NOT NULL,
        updated_at             TEXT NOT NULL,
        original_qbo_id        TEXT,
        original_snapshot_json TEXT,
        edit_reason            TEXT
      );
      CREATE TABLE IF NOT EXISTS master_data_draft_versions (
        id         INTEGER PRIMARY KEY,
        draft_id   TEXT NOT NULL,
        version    INTEGER NOT NULL,
        diff_json  TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS master_data_approvals (
        draft_id        TEXT PRIMARY KEY,
        approved_by     TEXT NOT NULL,
        approval_note   TEXT,
        approved_at     TEXT NOT NULL,
        draft_version   INTEGER NOT NULL,
        payload_hash    TEXT NOT NULL,
        source          TEXT NOT NULL DEFAULT 'claude',
        approval_action TEXT NOT NULL DEFAULT 'approved'
      );
      CREATE TABLE IF NOT EXISTS master_data_rejections (
        id               INTEGER PRIMARY KEY,
        draft_id         TEXT NOT NULL,
        rejected_by      TEXT NOT NULL,
        rejection_reason TEXT,
        rejected_at      TEXT NOT NULL,
        draft_version    INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS master_data_postings (
        id                   INTEGER PRIMARY KEY,
        draft_id             TEXT,
        entity_type          TEXT,
        qbo_id               TEXT,
        sync_token           TEXT,
        request_payload_json TEXT NOT NULL,
        response_payload_json TEXT NOT NULL,
        posted_at            TEXT NOT NULL
      );
    `);
  }
}

export const masterDataStore = new MasterDataStore();
