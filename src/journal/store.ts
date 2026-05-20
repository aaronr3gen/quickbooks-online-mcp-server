import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { DatabaseSync } from "node:sqlite";
import { JournalApprovalRecord, JournalDraftRecord } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function defaultDbPath(): string {
  const url = process.env.DATABASE_URL || "file:./data/journal-workflow.sqlite";
  if (url.startsWith("file:")) return path.resolve(url.slice("file:".length));
  return path.join(__dirname, "..", "..", "data", "journal-workflow.sqlite");
}

export class JournalStore {
  private readonly db: DatabaseSync;

  constructor(filePath = defaultDbPath()) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.migrate();
  }

  upsertDraft(draft: JournalDraftRecord, versionEvent?: any): void {
    this.db.prepare(`
      INSERT INTO journal_drafts (
        draft_id, type, version, status, input_json, validation_json, qbo_payload_json,
        created_at, updated_at, original_qbo_journal_entry_id, original_snapshot_json, edit_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(draft_id) DO UPDATE SET
        type = excluded.type,
        version = excluded.version,
        status = excluded.status,
        input_json = excluded.input_json,
        validation_json = excluded.validation_json,
        qbo_payload_json = excluded.qbo_payload_json,
        updated_at = excluded.updated_at,
        original_qbo_journal_entry_id = excluded.original_qbo_journal_entry_id,
        original_snapshot_json = excluded.original_snapshot_json,
        edit_reason = excluded.edit_reason
    `).run(
      draft.draftId,
      draft.type,
      draft.version,
      draft.status,
      JSON.stringify(draft.input),
      JSON.stringify(draft.validation),
      JSON.stringify(draft.qboPayload),
      draft.createdAt,
      draft.updatedAt,
      draft.originalQboJournalEntryId || null,
      draft.originalSnapshot ? JSON.stringify(draft.originalSnapshot) : null,
      draft.editReason || null
    );

    if (versionEvent) {
      this.db.prepare(`
        INSERT INTO journal_draft_versions (draft_id, version, diff_json, created_at)
        VALUES (?, ?, ?, ?)
      `).run(versionEvent.draftId, versionEvent.version, JSON.stringify(versionEvent.diff), versionEvent.at);
    }
  }

  getDraft(draftId: string): JournalDraftRecord | undefined {
    const row = this.db.prepare("SELECT * FROM journal_drafts WHERE draft_id = ?").get(draftId) as any;
    if (!row) return undefined;
    return {
      draftId: row.draft_id,
      type: row.type,
      version: row.version,
      status: row.status,
      input: JSON.parse(row.input_json),
      validation: JSON.parse(row.validation_json),
      qboPayload: JSON.parse(row.qbo_payload_json),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      originalQboJournalEntryId: row.original_qbo_journal_entry_id || undefined,
      originalSnapshot: row.original_snapshot_json ? JSON.parse(row.original_snapshot_json) : undefined,
      editReason: row.edit_reason || undefined,
    };
  }

  addApproval(approval: JournalApprovalRecord): void {
    this.db.prepare(`
      INSERT INTO journal_approvals (draft_id, approved_by, approval_note, approved_at, draft_version, payload_hash)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(draft_id) DO UPDATE SET
        approved_by = excluded.approved_by,
        approval_note = excluded.approval_note,
        approved_at = excluded.approved_at,
        draft_version = excluded.draft_version,
        payload_hash = excluded.payload_hash
    `).run(approval.draftId, approval.approvedBy, approval.approvalNote || null, approval.approvedAt, approval.draftVersion, approval.payloadHash);
    this.addAudit({ type: "journal.approved", at: approval.approvedAt, draftId: approval.draftId, actor: approval.approvedBy });
  }

  getApproval(draftId: string): JournalApprovalRecord | undefined {
    const row = this.db.prepare("SELECT * FROM journal_approvals WHERE draft_id = ?").get(draftId) as any;
    if (!row) return undefined;
    return {
      draftId: row.draft_id,
      approvedBy: row.approved_by,
      approvalNote: row.approval_note || undefined,
      approvedAt: row.approved_at,
      draftVersion: row.draft_version,
      payloadHash: row.payload_hash,
    };
  }

  addPosting(posting: any): void {
    this.db.prepare(`
      INSERT INTO journal_postings (
        draft_id, qbo_journal_entry_id, sync_token, request_payload_json, response_payload_json, posted_at
      ) VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      posting.draftId || null,
      posting.qboJournalEntryId || posting.reversalJournalEntryId || null,
      posting.syncToken || null,
      JSON.stringify(posting.requestPayload || {}),
      JSON.stringify(posting.responsePayload || {}),
      posting.timestamp
    );
    this.addAudit({ type: posting.type || "journal.posted", at: posting.timestamp, payload: posting });
  }

  addApiLog(log: any): void {
    this.db.prepare(`
      INSERT INTO journal_api_logs (operation, request_json, response_json, error, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(log.operation, JSON.stringify(log.request || {}), log.response ? JSON.stringify(log.response) : null, log.error || null, log.createdAt || new Date().toISOString());
  }

  addAudit(event: any): void {
    this.db.prepare(`
      INSERT INTO audit_events (event_type, actor, payload_json, created_at)
      VALUES (?, ?, ?, ?)
    `).run(event.type, event.actor || null, JSON.stringify(event), event.at || new Date().toISOString());
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS journal_drafts (
        draft_id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        version INTEGER NOT NULL,
        status TEXT NOT NULL,
        input_json TEXT NOT NULL,
        validation_json TEXT NOT NULL,
        qbo_payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        original_qbo_journal_entry_id TEXT,
        original_snapshot_json TEXT,
        edit_reason TEXT
      );
      CREATE TABLE IF NOT EXISTS journal_draft_versions (
        id INTEGER PRIMARY KEY,
        draft_id TEXT NOT NULL,
        version INTEGER NOT NULL,
        diff_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS journal_approvals (
        draft_id TEXT PRIMARY KEY,
        approved_by TEXT NOT NULL,
        approval_note TEXT,
        approved_at TEXT NOT NULL,
        draft_version INTEGER NOT NULL,
        payload_hash TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS journal_postings (
        id INTEGER PRIMARY KEY,
        draft_id TEXT,
        qbo_journal_entry_id TEXT,
        sync_token TEXT,
        request_payload_json TEXT NOT NULL,
        response_payload_json TEXT NOT NULL,
        posted_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS journal_api_logs (
        id INTEGER PRIMARY KEY,
        operation TEXT NOT NULL,
        request_json TEXT NOT NULL,
        response_json TEXT,
        error TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS qbo_connections (
        realm_id TEXT PRIMARY KEY,
        environment TEXT NOT NULL,
        token_ciphertext TEXT,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_events (
        id INTEGER PRIMARY KEY,
        event_type TEXT NOT NULL,
        actor TEXT,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }
}

export const journalStore = new JournalStore();
