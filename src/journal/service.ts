import crypto from "crypto";
import { journalStore } from "./store.js";
import { JournalDraftInput } from "./types.js";
import { buildQboJournalPayload, payloadHash, validateJournalDraft } from "./validation.js";
import * as qbo from "./qbo.js";

const POST_CONFIRMATION = "I approve posting this journal to QuickBooks Online";
const VOID_CONFIRMATION = "I approve reversing or deleting this journal in QuickBooks Online";

function now(): string {
  return new Date().toISOString();
}

function requireWritesEnabled(): void {
  if (process.env.SAFE_MODE === "true") throw new Error("SAFE_MODE=true disables all QBO write operations.");
  if (process.env.ENABLE_QBO_WRITES !== "true") throw new Error("ENABLE_QBO_WRITES must be true for QBO write operations.");
}

function diff(before: any, after: any): any {
  return { before, after };
}

export async function createDraft(input: JournalDraftInput): Promise<any> {
  const accounts = await qbo.listAccounts();
  const duplicateDocNumber = await hasDuplicateDocNumber(input.docNumber);
  const similarRecentJournal = await hasSimilarRecentJournal(input);
  const qboPayload = buildQboJournalPayload(input);
  const validation = validateJournalDraft(input, accounts, { duplicateDocNumber, similarRecentJournal });
  const timestamp = now();
  const draft = {
    draftId: `jd_${crypto.randomUUID()}`,
    type: "create" as const,
    version: 1,
    status: "draft" as const,
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  journalStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, warnings: validation.warnings, errors: validation.errors, qboPayload };
}

export async function updateDraft(draftId: string, patch: Partial<JournalDraftInput>): Promise<any> {
  const draft = journalStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input;
  const input = { ...draft.input, ...patch, lines: patch.lines || draft.input.lines };
  const accounts = await qbo.listAccounts();
  const duplicateDocNumber = await hasDuplicateDocNumber(input.docNumber);
  const similarRecentJournal = await hasSimilarRecentJournal(input);
  const qboPayload = buildQboJournalPayload(input);
  const validation = validateJournalDraft(input, accounts, { duplicateDocNumber, similarRecentJournal });
  const updated = {
    ...draft,
    input,
    validation,
    qboPayload,
    version: draft.version + 1,
    status: "draft" as const,
    updatedAt: now(),
  };
  journalStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: diff(before, input) });
  return { draftId, version: updated.version, validation, warnings: validation.warnings, errors: validation.errors, qboPayload };
}

export function getDraft(draftId: string): any {
  const draft = journalStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  return { ...draft, approval: journalStore.getApproval(draftId) };
}

export function approveDraft(draftId: string, approvedBy: string, approvalNote?: string): any {
  const draft = journalStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.validation.errors.length > 0) throw new Error("Cannot approve a draft with blocking validation errors.");
  const approval = {
    draftId,
    approvedBy,
    approvalNote,
    approvedAt: now(),
    draftVersion: draft.version,
    payloadHash: payloadHash(draft.qboPayload),
  };
  journalStore.addApproval(approval);
  journalStore.upsertDraft({ ...draft, status: "approved", updatedAt: approval.approvedAt });
  return approval;
}

export async function postApprovedDraft(draftId: string, approvedBy: string, approvalConfirmation: string): Promise<any> {
  requireWritesEnabled();
  if (approvalConfirmation !== POST_CONFIRMATION) throw new Error("approvalConfirmation did not match the required posting confirmation.");
  const draft = journalStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.validation.errors.length > 0) throw new Error("Cannot post a draft with validation errors.");
  const approval = journalStore.getApproval(draftId);
  if (!approval) throw new Error("Draft has not been approved.");
  if (approval.approvedBy !== approvedBy) throw new Error("approvedBy must match the stored approver.");
  if (approval.payloadHash !== payloadHash(draft.qboPayload)) throw new Error("Draft payload changed after approval; re-approval is required.");
  const response = await qbo.createJournalEntry(draft.qboPayload);
  const timestamp = now();
  journalStore.addPosting({ type: "journal.posted", draftId, qboJournalEntryId: response.Id, syncToken: response.SyncToken, requestPayload: draft.qboPayload, responsePayload: response, timestamp });
  journalStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function createEditDraft(qboJournalEntryId: string, editReason: string, requestedChanges: Partial<JournalDraftInput>): Promise<any> {
  const original = await qbo.getJournalEntry(qboJournalEntryId);
  const baseInput = qboJournalToDraftInput(original, requestedChanges);
  const result = await createDraft(baseInput);
  const draft = journalStore.getDraft(result.draftId)!;
  journalStore.upsertDraft({ ...draft, type: "edit", originalQboJournalEntryId: qboJournalEntryId, originalSnapshot: original, editReason });
  return { ...result, originalSnapshot: original };
}

export async function postApprovedUpdate(draftId: string, approvedBy: string, approvalConfirmation: string): Promise<any> {
  requireWritesEnabled();
  if (approvalConfirmation !== POST_CONFIRMATION) throw new Error("approvalConfirmation did not match the required posting confirmation.");
  const draft = journalStore.getDraft(draftId);
  if (!draft || draft.type !== "edit" || !draft.originalQboJournalEntryId) throw new Error("Edit draft not found.");
  if (draft.validation.errors.length > 0) throw new Error("Cannot update a journal from a draft with validation errors.");
  const latest = await qbo.getJournalEntry(draft.originalQboJournalEntryId);
  const payload = { ...draft.qboPayload, Id: latest.Id, SyncToken: latest.SyncToken, sparse: false };
  const approval = journalStore.getApproval(draftId);
  if (!approval || approval.approvedBy !== approvedBy || approval.payloadHash !== payloadHash(draft.qboPayload)) {
    throw new Error("Valid approval not found for the current update payload.");
  }
  const response = await qbo.updateJournalEntry(payload);
  const timestamp = now();
  journalStore.addPosting({ type: "journal.updated", draftId, qboJournalEntryId: response.Id, syncToken: response.SyncToken, beforeSnapshot: latest, requestPayload: payload, responsePayload: response, timestamp });
  journalStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function voidOrReverseJournal(input: {
  qboJournalEntryId: string;
  mode?: "reverse" | "delete";
  reversalDate?: string;
  reason: string;
  approvedBy: string;
  approvalConfirmation: string;
}): Promise<any> {
  requireWritesEnabled();
  if (input.approvalConfirmation !== VOID_CONFIRMATION) throw new Error("approvalConfirmation did not match the required reversal/delete confirmation.");
  if (input.reversalDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.reversalDate)) throw new Error("reversalDate must use YYYY-MM-DD format.");
  const mode = input.mode || "reverse";
  const original = await qbo.getJournalEntry(input.qboJournalEntryId);
  if (mode === "delete") {
    if (process.env.ENABLE_QBO_JOURNAL_DELETE !== "true") throw new Error("ENABLE_QBO_JOURNAL_DELETE must be true to delete QBO journals.");
    const response = await qbo.deleteJournalEntry({ Id: original.Id, SyncToken: original.SyncToken });
    journalStore.addPosting({ type: "journal.deleted", qboJournalEntryId: original.Id, approvedBy: input.approvedBy, requestPayload: { Id: original.Id, SyncToken: original.SyncToken }, responsePayload: response, timestamp: now(), reason: input.reason });
    return { mode, response };
  }
  const reversal = reversePayload(original, input.reversalDate, input.reason);
  const response = await qbo.createJournalEntry(reversal);
  journalStore.addPosting({ type: "journal.reversed", qboJournalEntryId: original.Id, reversalJournalEntryId: response.Id, approvedBy: input.approvedBy, requestPayload: reversal, responsePayload: response, timestamp: now(), reason: input.reason });
  return { mode: "reverse", originalId: original.Id, reversal: response };
}

function reversePayload(original: any, reversalDate: string | undefined, reason: string): any {
  return {
    TxnDate: reversalDate || new Date().toISOString().slice(0, 10),
    PrivateNote: `Reversal of QBO JournalEntry ${original.Id}: ${reason}`,
    Line: (original.Line || []).map((line: any) => ({
      ...line,
      Id: undefined,
      JournalEntryLineDetail: {
        ...line.JournalEntryLineDetail,
        PostingType: line.JournalEntryLineDetail?.PostingType === "Debit" ? "Credit" : "Debit",
      },
    })),
  };
}

function qboJournalToDraftInput(original: any, changes: Partial<JournalDraftInput>): JournalDraftInput {
  const inferred: JournalDraftInput = {
    realmId: process.env.QUICKBOOKS_REALM_ID || "",
    txnDate: original.TxnDate,
    docNumber: original.DocNumber,
    privateNote: original.PrivateNote,
    currencyRef: original.CurrencyRef?.value,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO JournalEntry.",
    lines: (original.Line || []).map((line: any) => ({
      postingType: line.JournalEntryLineDetail?.PostingType,
      amount: line.Amount,
      accountRef: line.JournalEntryLineDetail?.AccountRef,
      description: line.Description,
      entityRef: line.JournalEntryLineDetail?.Entity ? {
        type: line.JournalEntryLineDetail.Entity.Type,
        value: line.JournalEntryLineDetail.Entity.EntityRef?.value,
        name: line.JournalEntryLineDetail.Entity.EntityRef?.name,
      } : undefined,
      classRef: line.JournalEntryLineDetail?.ClassRef,
      departmentRef: line.JournalEntryLineDetail?.DepartmentRef,
    })),
  };
  return { ...inferred, ...changes, lines: changes.lines || inferred.lines };
}

async function hasDuplicateDocNumber(docNumber?: string): Promise<boolean> {
  if (!docNumber) return false;
  try {
    const rows = await qbo.searchJournalEntries({ DocNumber: docNumber, limit: 1 });
    return rows.length > 0;
  } catch {
    return false;
  }
}

async function hasSimilarRecentJournal(input: JournalDraftInput): Promise<boolean> {
  try {
    const rows = await qbo.searchJournalEntries({ TxnDate: input.txnDate, limit: 20 });
    const accountIds = new Set(input.lines.map((line) => line.accountRef.value));
    const total = input.lines.reduce((sum, line) => sum + line.amount, 0);
    return rows.some((journal) => {
      const qboTotal = (journal.Line || []).reduce((sum: number, line: any) => sum + Number(line.Amount || 0), 0);
      const qboAccounts = new Set((journal.Line || []).map((line: any) => line.JournalEntryLineDetail?.AccountRef?.value));
      const sharesAccount = [...accountIds].some((id) => qboAccounts.has(id));
      return sharesAccount && Math.round(qboTotal * 100) === Math.round(total * 100);
    });
  } catch {
    return false;
  }
}
