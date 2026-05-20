import { describe, expect, it } from "@jest/globals";
import { buildQboJournalPayload, payloadHash, validateJournalDraft } from "../../src/journal/validation";
import { AccountSummary, JournalDraftInput } from "../../src/journal/types";

const accounts: AccountSummary[] = [
  { Id: "1", Name: "Cash", AccountType: "Bank", Active: true },
  { Id: "2", Name: "Revenue", AccountType: "Income", Active: true },
  { Id: "3", Name: "Accounts Receivable", AccountType: "Accounts Receivable", Active: true },
  { Id: "4", Name: "Accounts Payable", AccountType: "Accounts Payable", Active: true },
  { Id: "5", Name: "Old Expense", AccountType: "Expense", Active: false },
];

const validDraft: JournalDraftInput = {
  realmId: "123",
  txnDate: "2026-05-20",
  privateNote: "Accrual",
  lines: [
    { postingType: "Debit", amount: 25.25, accountRef: { value: "1", name: "Cash" } },
    { postingType: "Credit", amount: 25.25, accountRef: { value: "2", name: "Revenue" } },
  ],
  createdBy: "tester",
  aiSummary: "Balanced test journal",
};

describe("journal validation", () => {
  it("accepts a balanced two-line journal", () => {
    const result = validateJournalDraft(validDraft, accounts, { today: new Date("2026-05-21T00:00:00Z") });

    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("rejects unbalanced debits and credits to cents", () => {
    const result = validateJournalDraft({
      ...validDraft,
      lines: [
        { postingType: "Debit", amount: 10.005, accountRef: { value: "1" } },
        { postingType: "Credit", amount: 10, accountRef: { value: "2" } },
      ],
    }, accounts);

    expect(result.errors).toContain("Debits must equal credits to 2 decimal places.");
  });

  it("requires active QBO accounts and positive amounts", () => {
    const result = validateJournalDraft({
      ...validDraft,
      lines: [
        { postingType: "Debit", amount: -1, accountRef: { value: "missing" } },
        { postingType: "Credit", amount: 1, accountRef: { value: "5" } },
      ],
    }, accounts);

    expect(result.errors).toEqual(expect.arrayContaining([
      "Line 1: amount must be positive.",
      "Line 1: accountRef.value does not match an existing QBO account.",
      "Line 2: account Old Expense is inactive.",
    ]));
  });

  it("uses account Id in inactive account errors when the account has no name", () => {
    const result = validateJournalDraft({
      ...validDraft,
      lines: [
        { postingType: "Debit", amount: 1, accountRef: { value: "6" } },
        { postingType: "Credit", amount: 1, accountRef: { value: "2" } },
      ],
    }, [...accounts, { Id: "6", AccountType: "Expense", Active: false }]);

    expect(result.errors).toContain("Line 1: account 6 is inactive.");
  });

  it("requires customer entities for A/R and vendor entities for A/P", () => {
    const result = validateJournalDraft({
      ...validDraft,
      lines: [
        { postingType: "Debit", amount: 5, accountRef: { value: "3" }, entityRef: { type: "Vendor", value: "v1" } },
        { postingType: "Credit", amount: 5, accountRef: { value: "4" }, entityRef: { type: "Customer", value: "c1" } },
      ],
    }, accounts);

    expect(result.errors).toEqual(expect.arrayContaining([
      "Line 1: Accounts Receivable lines require a Customer entityRef.",
      "Line 2: Accounts Payable lines require a Vendor entityRef.",
    ]));
  });

  it("rejects invalid dates, single-line drafts, and invalid posting types", () => {
    const result = validateJournalDraft({
      ...validDraft,
      txnDate: "20-05-2026",
      privateNote: undefined,
      lines: [
        { postingType: "Sideways" as "Debit", amount: 5, accountRef: { value: "1" } },
      ],
    }, accounts);

    expect(result.errors).toEqual(expect.arrayContaining([
      "txnDate must use YYYY-MM-DD format.",
      "Journal entries require at least two lines.",
      "Line 1: postingType must be Debit or Credit.",
    ]));
    expect(result.warnings).toContain("Memo/private note and support references are blank.");
  });

  it("emits configured duplicate, similar, and outside-month warnings", () => {
    const result = validateJournalDraft(validDraft, accounts, {
      duplicateDocNumber: true,
      similarRecentJournal: true,
      today: new Date("2026-06-01T00:00:00Z"),
    });

    expect(result.warnings).toEqual(expect.arrayContaining([
      "Posting date is outside the current month.",
      "A journal entry with this DocNumber already exists.",
      "A similar journal entry with the same date, amount, or accounts was posted recently.",
    ]));
  });

  it("builds optional QBO payload fields when supplied", () => {
    const payload = buildQboJournalPayload({
      ...validDraft,
      docNumber: "JE-100",
      currencyRef: "USD",
      lines: [
        {
          postingType: "Debit",
          amount: 25.25,
          accountRef: { value: "1", name: "Cash" },
          description: "Debit line",
          classRef: { value: "10", name: "Admin" },
          departmentRef: { value: "20", name: "HQ" },
        },
        {
          postingType: "Credit",
          amount: 25.25,
          accountRef: { value: "3", name: "Accounts Receivable" },
          entityRef: { type: "Customer", value: "30", name: "Customer A" },
        },
      ],
    });

    expect(payload.DocNumber).toBe("JE-100");
    expect(payload.CurrencyRef).toEqual({ value: "USD" });
    expect(payload.Line[0].Description).toBe("Debit line");
    expect(payload.Line[0].JournalEntryLineDetail.ClassRef).toEqual({ value: "10", name: "Admin" });
    expect(payload.Line[0].JournalEntryLineDetail.DepartmentRef).toEqual({ value: "20", name: "HQ" });
    expect(payload.Line[1].JournalEntryLineDetail.Entity).toEqual({
      Type: "Customer",
      EntityRef: { value: "30", name: "Customer A" },
    });
  });

  it("builds minimal QBO payloads without optional fields", () => {
    const payload = buildQboJournalPayload({
      ...validDraft,
      privateNote: undefined,
    });

    expect(payload).not.toHaveProperty("PrivateNote");
    expect(payload).not.toHaveProperty("DocNumber");
    expect(payload).not.toHaveProperty("CurrencyRef");
    expect(payload.Line[0]).not.toHaveProperty("Description");
  });

  it("does not warn for blank memo when support references exist", () => {
    const result = validateJournalDraft({
      ...validDraft,
      privateNote: undefined,
      supportRefs: ["support.pdf"],
    }, accounts);

    expect(result.warnings).not.toContain("Memo/private note and support references are blank.");
  });

  it("handles a missing lines collection defensively", () => {
    const result = validateJournalDraft({
      ...validDraft,
      lines: undefined as unknown as JournalDraftInput["lines"],
    }, accounts);

    expect(result.errors).toContain("Journal entries require at least two lines.");
  });

  it("builds stable QBO payload hashes independent of object key order", () => {
    const first = buildQboJournalPayload(validDraft);
    const second = { Line: first.Line, PrivateNote: first.PrivateNote, TxnDate: first.TxnDate };

    expect(payloadHash(first)).toBe(payloadHash(second));
  });
});
