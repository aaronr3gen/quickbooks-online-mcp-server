import crypto from "crypto";
import {
  AccountSummary,
  JournalDraftInput,
  JournalDraftLine,
  JournalValidationResult,
} from "./types.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function cents(amount: number): number {
  return Math.round(amount * 100);
}

export function stableStringify(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
    .join(",")}}`;
}

export function payloadHash(payload: any): string {
  return crypto.createHash("sha256").update(stableStringify(payload)).digest("hex");
}

export function buildQboJournalPayload(input: JournalDraftInput): any {
  return {
    TxnDate: input.txnDate,
    ...(input.docNumber ? { DocNumber: input.docNumber } : {}),
    ...(input.privateNote ? { PrivateNote: input.privateNote } : {}),
    ...(input.currencyRef ? { CurrencyRef: { value: input.currencyRef } } : {}),
    Line: input.lines.map((line) => ({
      DetailType: "JournalEntryLineDetail",
      Amount: line.amount,
      ...(line.description ? { Description: line.description } : {}),
      JournalEntryLineDetail: {
        PostingType: line.postingType,
        AccountRef: line.accountRef,
        ...(line.entityRef ? { Entity: { Type: line.entityRef.type, EntityRef: { value: line.entityRef.value, name: line.entityRef.name } } } : {}),
        ...(line.classRef ? { ClassRef: line.classRef } : {}),
        ...(line.departmentRef ? { DepartmentRef: line.departmentRef } : {}),
      },
    })),
  };
}

export function validateJournalDraft(
  input: JournalDraftInput,
  accounts: AccountSummary[],
  options: { duplicateDocNumber?: boolean; similarRecentJournal?: boolean; today?: Date } = {}
): JournalValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const accountById = new Map(accounts.map((account) => [account.Id, account]));

  if (!DATE_RE.test(input.txnDate) || Number.isNaN(Date.parse(`${input.txnDate}T00:00:00Z`))) {
    errors.push("txnDate must use YYYY-MM-DD format.");
  }

  if (!input.lines || input.lines.length < 2) {
    errors.push("Journal entries require at least two lines.");
  }

  let debitCents = 0;
  let creditCents = 0;
  for (const [index, line] of (input.lines || []).entries()) {
    validateLine(index, line, accountById, errors);
    if (line.postingType === "Debit") debitCents += cents(line.amount);
    if (line.postingType === "Credit") creditCents += cents(line.amount);
  }

  if (debitCents !== creditCents) {
    errors.push("Debits must equal credits to 2 decimal places.");
  }

  const now = options.today || new Date();
  const txnDate = new Date(`${input.txnDate}T00:00:00Z`);
  if (!Number.isNaN(txnDate.getTime())) {
    const sameMonth = txnDate.getUTCFullYear() === now.getUTCFullYear() && txnDate.getUTCMonth() === now.getUTCMonth();
    if (!sameMonth) warnings.push("Posting date is outside the current month.");
  }

  if (!input.privateNote && (!input.supportRefs || input.supportRefs.length === 0)) {
    warnings.push("Memo/private note and support references are blank.");
  }

  if (options.duplicateDocNumber) warnings.push("A journal entry with this DocNumber already exists.");
  if (options.similarRecentJournal) warnings.push("A similar journal entry with the same date, amount, or accounts was posted recently.");

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

function validateLine(
  index: number,
  line: JournalDraftLine,
  accountById: Map<string, AccountSummary>,
  errors: string[]
): void {
  const lineName = `Line ${index + 1}`;
  if (line.postingType !== "Debit" && line.postingType !== "Credit") {
    errors.push(`${lineName}: postingType must be Debit or Credit.`);
  }
  if (typeof line.amount !== "number" || !Number.isFinite(line.amount) || line.amount <= 0) {
    errors.push(`${lineName}: amount must be positive.`);
  }
  const account = accountById.get(line.accountRef?.value);
  if (!account) {
    errors.push(`${lineName}: accountRef.value does not match an existing QBO account.`);
    return;
  }
  if (account.Active === false) {
    errors.push(`${lineName}: account ${account.Name || account.Id} is inactive.`);
  }
  if (account.AccountType === "Accounts Receivable" && line.entityRef?.type !== "Customer") {
    errors.push(`${lineName}: Accounts Receivable lines require a Customer entityRef.`);
  }
  if (account.AccountType === "Accounts Payable" && line.entityRef?.type !== "Vendor") {
    errors.push(`${lineName}: Accounts Payable lines require a Vendor entityRef.`);
  }
}
