import { describe, expect, it, beforeEach, jest } from "@jest/globals";

// ── Mock data ─────────────────────────────────────────────────────────────────

const mockClasses = [
  { Id: "cl1", Name: "Marketing", Active: true, SyncToken: "0" },
];

const mockDepartments = [
  { Id: "dept1", Name: "Sales", Active: true, SyncToken: "0" },
];

const mockTerms = [
  { Id: "t1", Name: "Net 30", Type: "STANDARD", DueDays: 30, Active: true, SyncToken: "0" },
];

const mockPaymentMethods = [
  { Id: "pm1", Name: "Visa", Type: "CREDIT_CARD", Active: true, SyncToken: "0" },
];

const mockAccounts = [
  { Id: "1", Name: "Cash", AccountType: "Bank", Active: true, SyncToken: "0" },
  { Id: "2", Name: "Revenue", AccountType: "Income", Active: true, SyncToken: "0" },
];

const mockVendors = [
  { Id: "v1", DisplayName: "Existing Vendor", Active: true, SyncToken: "0" },
];

const mockCustomers = [
  { Id: "c1", DisplayName: "Existing Customer", Active: true, SyncToken: "0" },
];

// ── ESM-compatible module mocks (must precede dynamic import) ─────────────────

jest.unstable_mockModule("../../src/clients/quickbooks-client", () => ({
  quickbooksClient: { authenticate: jest.fn(), getQuickbooks: jest.fn() },
}));

jest.unstable_mockModule("../../src/master-data/account-qbo", () => ({
  listAccounts: jest.fn(async () => mockAccounts),
  searchAccounts: jest.fn(async () => mockAccounts),
  getAccount: jest.fn(async (id: string) => {
    const found = mockAccounts.find((a) => a.Id === id);
    return found ?? { Id: id, Name: "Test", AccountType: "Expense", Active: true, SyncToken: "1" };
  }),
  createAccount: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-acct-id", SyncToken: "0" })),
  updateAccount: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/vendor-qbo", () => ({
  listVendors: jest.fn(async () => mockVendors),
  searchVendors: jest.fn(async () => mockVendors),
  getVendor: jest.fn(async (id: string) => {
    const found = mockVendors.find((v) => v.Id === id);
    if (found) {
      return {
        ...found,
        CompanyName: "Found Corp",
        PrimaryEmailAddr: { Address: "found@vendor.com" },
        PrimaryPhone: { FreeFormNumber: "555-1234" },
      };
    }
    return { Id: id, DisplayName: "TestVendor", Active: true, SyncToken: "1" };
  }),
  createVendor: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-vendor-id", SyncToken: "0" })),
  updateVendor: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/customer-qbo", () => ({
  listCustomers: jest.fn(async () => mockCustomers),
  searchCustomers: jest.fn(async () => mockCustomers),
  getCustomer: jest.fn(async (id: string) => {
    const found = mockCustomers.find((c) => c.Id === id);
    if (found) {
      return {
        ...found,
        CompanyName: "Found Co",
        PrimaryEmailAddr: { Address: "found@customer.com" },
        PrimaryPhone: { FreeFormNumber: "555-9999" },
      };
    }
    return { Id: id, DisplayName: "TestCustomer", Active: true, SyncToken: "1" };
  }),
  createCustomer: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-cust-id", SyncToken: "0" })),
  updateCustomer: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/class-qbo", () => ({
  listClasses: jest.fn(async () => mockClasses),
  searchClasses: jest.fn(async () => mockClasses),
  getClass: jest.fn(async (id: string) => {
    const found = mockClasses.find((c) => c.Id === id);
    return found ?? { Id: id, Name: "TestClass", Active: true, SyncToken: "1" };
  }),
  createClass: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-class-id", SyncToken: "0" })),
  updateClass: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/department-qbo", () => ({
  listDepartments: jest.fn(async () => mockDepartments),
  searchDepartments: jest.fn(async () => mockDepartments),
  getDepartment: jest.fn(async (id: string) => {
    const found = mockDepartments.find((d) => d.Id === id);
    return found ?? { Id: id, Name: "TestDept", Active: true, SyncToken: "1" };
  }),
  createDepartment: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-dept-id", SyncToken: "0" })),
  updateDepartment: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/term-qbo", () => ({
  listTerms: jest.fn(async () => mockTerms),
  searchTerms: jest.fn(async () => mockTerms),
  getTerm: jest.fn(async (id: string) => {
    const found = mockTerms.find((t) => t.Id === id);
    return found ?? { Id: id, Name: "TestTerm", Type: "STANDARD", DueDays: 30, Active: true, SyncToken: "1" };
  }),
  createTerm: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-term-id", SyncToken: "0" })),
  updateTerm: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/payment-method-qbo", () => ({
  listPaymentMethods: jest.fn(async () => mockPaymentMethods),
  searchPaymentMethods: jest.fn(async () => mockPaymentMethods),
  getPaymentMethod: jest.fn(async (id: string) => {
    const found = mockPaymentMethods.find((m) => m.Id === id);
    return found ?? { Id: id, Name: "TestPM", Type: "CREDIT_CARD", Active: true, SyncToken: "1" };
  }),
  createPaymentMethod: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, Id: "new-pm-id", SyncToken: "0" })),
  updatePaymentMethod: jest.fn(async (payload: Record<string, unknown>) => ({ ...payload, SyncToken: "1" })),
}));

jest.unstable_mockModule("../../src/master-data/store", () => {
  const drafts = new Map<string, Record<string, unknown>>();
  const approvals = new Map<string, Record<string, unknown>>();
  const rejections: unknown[] = [];
  const postings: unknown[] = [];
  const audits: unknown[] = [];

  const fakeStore = {
    upsertDraft(draft: Record<string, unknown>, _versionEntry?: unknown) {
      drafts.set(draft.draftId as string, { ...draft });
    },
    getDraft(draftId: string) { return drafts.get(draftId); },
    addApproval(approval: Record<string, unknown>) {
      approvals.set(approval.draftId as string, { ...approval });
      audits.push(approval);
    },
    getApproval(draftId: string) { return approvals.get(draftId); },
    addRejection(r: unknown) { rejections.push(r); },
    addPosting(p: unknown) { postings.push(p); },
    addAudit(e: unknown) { audits.push(e); },
  };

  return { masterDataStore: fakeStore };
});

// ── Dynamic import after mocks ────────────────────────────────────────────────

const service = await import("../../src/master-data/service");

// ── Helpers ───────────────────────────────────────────────────────────────────

function setEnv(writes: string, safeMode: string) {
  process.env.ENABLE_QBO_WRITES = writes;
  process.env.SAFE_MODE = safeMode;
}

beforeEach(() => {
  setEnv("false", "true");
});

// ── Account draft lifecycle ────────────────────────────────────────────────────

describe("account draft lifecycle", () => {
  it("creates a draft with validation", async () => {
    const result = await service.createAccountDraft({
      name: "Test Expense",
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string; validation: { status: string } };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.validation.status).toBe("valid");
  });

  it("validates duplicate name as warning, not error", async () => {
    const result = await service.createAccountDraft({
      name: "Cash",
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[]; errors: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
    expect(result.validation.errors).toEqual([]);
  });

  it("stores draft and retrieves it", async () => {
    const { draftId } = await service.createAccountDraft({
      name: "Unique Account",
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const draft = service.getMasterDataDraft(draftId) as { draftId: string; status: string };
    expect(draft.draftId).toBe(draftId);
    expect(draft.status).toBe("draft");
  });

  it("getMasterDataDraft throws when not found", () => {
    expect(() => service.getMasterDataDraft("nonexistent-id")).toThrow("Draft not found");
  });

  it("updates an account draft and increments version", async () => {
    const { draftId } = await service.createAccountDraft({
      name: `UpdatableAccount-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const updated = await service.updateAccountDraft(draftId, { description: "Updated desc" }) as {
      version: number;
      validation: { status: string };
    };
    expect(updated.version).toBe(2);
    expect(updated.validation.status).toBe("valid");
  });

  it("updateAccountDraft throws when draft not found", async () => {
    await expect(service.updateAccountDraft("ghost-id", { name: "X" })).rejects.toThrow("Draft not found");
  });

  it("updateAccountDraft throws when draft is already posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `PostedUpdate-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE");

    await expect(service.updateAccountDraft(draftId, { description: "nope" })).rejects.toThrow("Posted drafts cannot be edited");
  });
});

// ── Account edit draft ────────────────────────────────────────────────────────

describe("account edit draft", () => {
  it("creates an edit draft from existing QBO account", async () => {
    const result = await service.createAccountEditDraft("1", "fix description", { description: "Better desc" }) as {
      draftId: string;
      validation: { status: string };
      originalSnapshot: unknown;
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.originalSnapshot).toBeDefined();
  });

  it("updateAccountDraft with edit draft populates originalAccountType branch", async () => {
    const { draftId } = await service.createAccountEditDraft("1", "fix name", { name: "Better Name" }) as { draftId: string };
    const updated = await service.updateAccountDraft(draftId, { description: "Another desc" }) as {
      version: number;
    };
    expect(updated.version).toBe(2);
  });

  it("posts an approved account update", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountEditDraft("1", "fix desc", { description: "Fixed" }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    const response = await service.postApprovedAccountUpdate(draftId, "approver1", "CONFIRM UPDATE") as { SyncToken: string };
    expect(response.SyncToken).toBe("1");
  });

  it("postApprovedAccountUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createAccountEditDraft("1", "r", {}) as { draftId: string };
    await expect(service.postApprovedAccountUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedAccountUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedAccountUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Account edit draft not found");
  });
});

// ── Account deactivation ──────────────────────────────────────────────────────

describe("account deactivation", () => {
  it("creates account deactivation draft with valid status", async () => {
    const result = await service.createAccountDeactivateDraft("1", "Closing account", "user1") as {
      draftId: string;
      validation: { status: string };
      qboPayload: { Active: boolean };
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.validation.status).toBe("valid");
    expect(result.qboPayload.Active).toBe(false);
  });

  it("blocks deactivation post when confirmation is wrong", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDeactivateDraft("1", "Closing", "user1") as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await expect(service.postApprovedAccountDeactivation(draftId, "approver1", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("posts approved account deactivation", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDeactivateDraft("1", "Close it", "user1") as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    const response = await service.postApprovedAccountDeactivation(draftId, "approver1", "CONFIRM DEACTIVATE") as { SyncToken: string };
    expect(response.SyncToken).toBe("1");
  });

  it("postApprovedAccountDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedAccountDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Account deactivation draft not found");
  });
});

// ── Approval ───────────────────────────────────────────────────────────────────

describe("approveMasterDataDraft", () => {
  it("approves a valid draft and records source=claude and approvalAction=approved", async () => {
    const { draftId } = await service.createAccountDraft({
      name: `Approvable-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const approval = service.approveMasterDataDraft(draftId, "approver1", "looks good") as {
      approvedBy: string;
      approvalNote: string;
      source: string;
      approvalAction: string;
      payloadHash: string;
    };

    expect(approval.approvedBy).toBe("approver1");
    expect(approval.approvalNote).toBe("looks good");
    expect(approval.source).toBe("claude");
    expect(approval.approvalAction).toBe("approved");
    expect(approval.payloadHash).toBeTruthy();
  });

  it("blocks approval when draft has validation errors", async () => {
    const { draftId } = await service.createAccountDraft({
      name: "",
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    expect(() => service.approveMasterDataDraft(draftId, "approver1")).toThrow("blocking validation errors");
  });

  it("blocks approval of a rejected draft", async () => {
    const { draftId } = await service.createAccountDraft({
      name: `RejectedApproval-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.rejectMasterDataDraft(draftId, "reviewer1", "wrong account type");
    expect(() => service.approveMasterDataDraft(draftId, "approver1")).toThrow("rejected");
  });

  it("approveMasterDataDraft throws when draft not found", () => {
    expect(() => service.approveMasterDataDraft("nonexistent", "approver1")).toThrow("Draft not found");
  });
});

// ── Rejection ─────────────────────────────────────────────────────────────────

describe("rejectMasterDataDraft", () => {
  it("rejects a draft and records rejectedBy and reason", async () => {
    const { draftId } = await service.createAccountDraft({
      name: `Rejectable-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const rejection = service.rejectMasterDataDraft(draftId, "reviewer1", "not needed") as {
      draftId: string;
      rejectedBy: string;
      rejectionReason: string;
    };
    expect(rejection.rejectedBy).toBe("reviewer1");
    expect(rejection.rejectionReason).toBe("not needed");

    const draft = service.getMasterDataDraft(draftId) as { status: string };
    expect(draft.status).toBe("rejected");
  });

  it("rejectMasterDataDraft throws when draft not found", () => {
    expect(() => service.rejectMasterDataDraft("nonexistent", "reviewer1")).toThrow("Draft not found");
  });

  it("rejectMasterDataDraft throws when draft is already posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `PostedReject-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE");
    expect(() => service.rejectMasterDataDraft(draftId, "reviewer1")).toThrow("already been posted");
  });
});

// ── Post blocking guards ───────────────────────────────────────────────────────

describe("postApprovedAccount — post-blocking guards", () => {
  async function setupApprovedAccountDraft(): Promise<string> {
    const { draftId } = await service.createAccountDraft({
      name: `Account-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1", "approved");
    return draftId;
  }

  it("blocks posting when SAFE_MODE=true", async () => {
    setEnv("true", "true");
    const draftId = await setupApprovedAccountDraft();
    await expect(service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("SAFE_MODE");
  });

  it("blocks posting when ENABLE_QBO_WRITES=false", async () => {
    setEnv("false", "false");
    const draftId = await setupApprovedAccountDraft();
    await expect(service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("ENABLE_QBO_WRITES");
  });

  it("blocks posting when confirmation is wrong", async () => {
    setEnv("true", "false");
    const draftId = await setupApprovedAccountDraft();
    await expect(service.postApprovedAccount(draftId, "approver1", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("blocks posting when draft is rejected", async () => {
    setEnv("true", "false");
    const draftId = await setupApprovedAccountDraft();
    service.rejectMasterDataDraft(draftId, "reviewer1");
    await expect(service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("rejected");
  });

  it("blocks posting when draft has not been approved", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `Unapproved-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    await expect(service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("approved");
  });

  it("blocks posting when approvedBy does not match", async () => {
    setEnv("true", "false");
    const draftId = await setupApprovedAccountDraft();
    await expect(service.postApprovedAccount(draftId, "wrong-approver", "CONFIRM CREATE")).rejects.toThrow("approvedBy must match");
  });

  it("posts successfully when all gates pass", async () => {
    setEnv("true", "false");
    const draftId = await setupApprovedAccountDraft();
    const response = await service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE") as { Id: string };
    expect(response.Id).toBe("new-acct-id");

    const draft = service.getMasterDataDraft(draftId) as { status: string };
    expect(draft.status).toBe("posted");
  });

  it("postApprovedAccount throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedAccount("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Account create draft not found");
  });
});

// ── Payload hash integrity ─────────────────────────────────────────────────────

describe("payload hash integrity", () => {
  it("blocks posting when draft payload changed after approval", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `HashTest-${Date.now()}`,
      accountType: "Expense",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    service.approveMasterDataDraft(draftId, "approver1");
    await service.updateAccountDraft(draftId, { description: "Changed after approval" });

    await expect(service.postApprovedAccount(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("payload changed");
  });
});

// ── approveAndPostMasterDataDraft ─────────────────────────────────────────────

describe("approveAndPostMasterDataDraft", () => {
  it("returns posted:false when SAFE_MODE=true", async () => {
    setEnv("true", "true");
    const { draftId } = await service.createAccountDraft({
      name: `SafeMode-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const result = await service.approveAndPostMasterDataDraft("account", draftId, "approver1", "CONFIRM CREATE") as {
      approved: boolean;
      posted: boolean;
      reason: string;
    };
    expect(result.approved).toBe(true);
    expect(result.posted).toBe(false);
    expect(result.reason).toBe("blocked_by_config");
  });

  it("returns posted:false when ENABLE_QBO_WRITES=false", async () => {
    setEnv("false", "false");
    const { draftId } = await service.createAccountDraft({
      name: `WritesOff-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const result = await service.approveAndPostMasterDataDraft("account", draftId, "approver1", "CONFIRM CREATE") as {
      approved: boolean;
      posted: boolean;
    };
    expect(result.approved).toBe(true);
    expect(result.posted).toBe(false);
  });

  it("posts account/create when writes are enabled", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `WriteEnabled-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    const result = await service.approveAndPostMasterDataDraft("account", draftId, "approver1", "CONFIRM CREATE", "approved by Aaron") as {
      approved: boolean;
      posted: boolean;
    };
    expect(result.approved).toBe(true);
    expect(result.posted).toBe(true);
  });

  it("posts account/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountEditDraft("1", "reason", { description: "d" }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("account", draftId, "approver1", "CONFIRM UPDATE") as {
      approved: boolean;
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("posts account/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDeactivateDraft("1", "close", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("account", draftId, "approver1", "CONFIRM DEACTIVATE") as {
      approved: boolean;
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("throws for unknown entityType via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createAccountDraft({
      name: `Unknown-${Date.now()}`,
      accountType: "Income",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };

    await expect(
      service.approveAndPostMasterDataDraft("invalid_entity_type" as unknown as "account", draftId, "approver1", "CONFIRM CREATE"),
    ).rejects.toThrow("No post function");
  });
});

// ── Vendor draft workflow ──────────────────────────────────────────────────────

describe("vendor draft workflow", () => {
  it("creates and approves a vendor draft", async () => {
    const { draftId } = await service.createVendorDraft({
      displayName: "New Vendor",
      createdBy: "user1",
      aiSummary: "Test vendor",
    }) as { draftId: string };

    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate displayName", async () => {
    const result = await service.createVendorDraft({
      displayName: "Existing Vendor",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a vendor draft", async () => {
    const { draftId } = await service.createVendorDraft({
      displayName: `UpdatableVendor-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updateVendorDraft(draftId, { companyName: "New Corp" }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updateVendorDraft throws when draft not found", async () => {
    await expect(service.updateVendorDraft("ghost", { displayName: "x" })).rejects.toThrow("Draft not found");
  });

  it("updateVendorDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createVendorDraft({
      displayName: `PostedVendor-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedVendor(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updateVendorDraft(draftId, { companyName: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates vendor edit draft (covers optional email/phone/companyName branches)", async () => {
    const result = await service.createVendorEditDraft("v1", "update contact", { phone: "555-9999" }) as {
      draftId: string;
      originalSnapshot: unknown;
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.originalSnapshot).toBeDefined();
  });

  it("creates vendor deactivation draft", async () => {
    const result = await service.createVendorDeactivateDraft("v1", "no longer used", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.qboPayload.Active).toBe(false);
  });

  it("blocks vendor post when SAFE_MODE=true", async () => {
    setEnv("true", "true");
    const { draftId } = await service.createVendorDraft({
      displayName: `SafeVendor-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await expect(service.postApprovedVendor(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("SAFE_MODE");
  });

  it("postApprovedVendor throws on wrong confirm", async () => {
    const { draftId } = await service.createVendorDraft({
      displayName: `WrongConfirm-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    await expect(service.postApprovedVendor(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedVendor throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedVendor("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Vendor create draft not found");
  });

  it("posts vendor/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createVendorDraft({
      displayName: `PostableVendor-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("vendor", draftId, "approver1", "CONFIRM CREATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("posts vendor/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createVendorEditDraft("v1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("vendor", draftId, "approver1", "CONFIRM UPDATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("posts vendor/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createVendorDeactivateDraft("v1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("vendor", draftId, "approver1", "CONFIRM DEACTIVATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("postApprovedVendorUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createVendorEditDraft("v1", "r", {}) as { draftId: string };
    await expect(service.postApprovedVendorUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedVendorUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedVendorUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Vendor edit draft not found");
  });

  it("postApprovedVendorDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createVendorDeactivateDraft("v1", "r", "user1") as { draftId: string };
    await expect(service.postApprovedVendorDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedVendorDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedVendorDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Vendor deactivation draft not found");
  });
});

// ── Customer draft workflow ────────────────────────────────────────────────────

describe("customer draft workflow", () => {
  it("creates and approves a customer draft", async () => {
    const { draftId } = await service.createCustomerDraft({
      displayName: "New Customer",
      createdBy: "user1",
      aiSummary: "Test customer",
    }) as { draftId: string };

    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate displayName", async () => {
    const result = await service.createCustomerDraft({
      displayName: "Existing Customer",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a customer draft", async () => {
    const { draftId } = await service.createCustomerDraft({
      displayName: `UpdatableCust-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updateCustomerDraft(draftId, { companyName: "Cust Corp" }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updateCustomerDraft throws when draft not found", async () => {
    await expect(service.updateCustomerDraft("ghost", { displayName: "x" })).rejects.toThrow("Draft not found");
  });

  it("updateCustomerDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createCustomerDraft({
      displayName: `PostedCust-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedCustomer(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updateCustomerDraft(draftId, { companyName: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates customer edit draft (covers optional email/phone/companyName branches)", async () => {
    const result = await service.createCustomerEditDraft("c1", "update info", { phone: "555-8888" }) as {
      draftId: string;
      originalSnapshot: unknown;
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.originalSnapshot).toBeDefined();
  });

  it("creates customer deactivation draft", async () => {
    const result = await service.createCustomerDeactivateDraft("c1", "no longer active", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.qboPayload.Active).toBe(false);
  });

  it("blocks customer post when ENABLE_QBO_WRITES=false", async () => {
    setEnv("false", "false");
    const { draftId } = await service.createCustomerDraft({
      displayName: `WritesOff-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await expect(service.postApprovedCustomer(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("ENABLE_QBO_WRITES");
  });

  it("postApprovedCustomer throws on wrong confirm", async () => {
    const { draftId } = await service.createCustomerDraft({
      displayName: `WrongConfirm-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    await expect(service.postApprovedCustomer(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedCustomer throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedCustomer("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Customer create draft not found");
  });

  it("posts customer/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createCustomerDraft({
      displayName: `PostableCust-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("customer", draftId, "approver1", "CONFIRM CREATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("posts customer/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createCustomerEditDraft("c1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("customer", draftId, "approver1", "CONFIRM UPDATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("posts customer/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createCustomerDeactivateDraft("c1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("customer", draftId, "approver1", "CONFIRM DEACTIVATE") as {
      posted: boolean;
    };
    expect(result.posted).toBe(true);
  });

  it("postApprovedCustomerUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createCustomerEditDraft("c1", "r", {}) as { draftId: string };
    await expect(service.postApprovedCustomerUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedCustomerUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedCustomerUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Customer edit draft not found");
  });

  it("postApprovedCustomerDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createCustomerDeactivateDraft("c1", "r", "user1") as { draftId: string };
    await expect(service.postApprovedCustomerDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedCustomerDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedCustomerDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Customer deactivation draft not found");
  });
});

// ── Phase F: Class workflow ────────────────────────────────────────────────────

describe("class draft workflow", () => {
  it("creates and approves a class draft", async () => {
    const { draftId } = await service.createClassDraft({
      name: "New Class",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate name", async () => {
    const result = await service.createClassDraft({
      name: "Marketing",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a class draft", async () => {
    const { draftId } = await service.createClassDraft({
      name: `UpdatableClass-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updateClassDraft(draftId, { name: "Renamed" }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updateClassDraft throws when draft not found", async () => {
    await expect(service.updateClassDraft("ghost", { name: "x" })).rejects.toThrow("Draft not found");
  });

  it("updateClassDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createClassDraft({
      name: `PostedClass-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedClass(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updateClassDraft(draftId, { name: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates class edit draft", async () => {
    const result = await service.createClassEditDraft("cl1", "fix name", { name: "Better Name" }) as {
      draftId: string;
      originalSnapshot: unknown;
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.originalSnapshot).toBeDefined();
  });

  it("creates class deactivation draft", async () => {
    const result = await service.createClassDeactivateDraft("cl1", "retire", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.draftId).toMatch(/^md_/);
    expect(result.qboPayload.Active).toBe(false);
  });

  it("blocks post when SAFE_MODE=true", async () => {
    setEnv("true", "true");
    const { draftId } = await service.createClassDraft({
      name: `SafeClass-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await expect(service.postApprovedClass(draftId, "approver1", "CONFIRM CREATE")).rejects.toThrow("SAFE_MODE");
  });

  it("posts class/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createClassDraft({
      name: `PostableClass-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("class", draftId, "approver1", "CONFIRM CREATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts class/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createClassEditDraft("cl1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("class", draftId, "approver1", "CONFIRM UPDATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts class/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createClassDeactivateDraft("cl1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("class", draftId, "approver1", "CONFIRM DEACTIVATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("postApprovedClass throws on wrong confirm", async () => {
    const { draftId } = await service.createClassDraft({ name: "x", createdBy: "u", aiSummary: "s" }) as { draftId: string };
    await expect(service.postApprovedClass(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedClass throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedClass("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Class create draft not found");
  });

  it("postApprovedClassUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createClassEditDraft("cl1", "r", {}) as { draftId: string };
    await expect(service.postApprovedClassUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedClassUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedClassUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Class edit draft not found");
  });

  it("postApprovedClassDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createClassDeactivateDraft("cl1", "r", "u") as { draftId: string };
    await expect(service.postApprovedClassDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedClassDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedClassDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Class deactivation draft not found");
  });
});

// ── Phase F: Department workflow ──────────────────────────────────────────────

describe("department draft workflow", () => {
  it("creates and approves a department draft", async () => {
    const { draftId } = await service.createDepartmentDraft({
      name: "New Dept",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate name", async () => {
    const result = await service.createDepartmentDraft({
      name: "Sales",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a department draft", async () => {
    const { draftId } = await service.createDepartmentDraft({
      name: `UpdatableDept-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updateDepartmentDraft(draftId, { name: "Renamed" }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updateDepartmentDraft throws when draft not found", async () => {
    await expect(service.updateDepartmentDraft("ghost", { name: "x" })).rejects.toThrow("Draft not found");
  });

  it("updateDepartmentDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createDepartmentDraft({
      name: `PostedDept-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedDepartment(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updateDepartmentDraft(draftId, { name: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates department edit draft", async () => {
    const result = await service.createDepartmentEditDraft("dept1", "fix", {}) as { draftId: string };
    expect(result.draftId).toMatch(/^md_/);
  });

  it("creates department deactivation draft", async () => {
    const result = await service.createDepartmentDeactivateDraft("dept1", "retire", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.qboPayload.Active).toBe(false);
  });

  it("posts department/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createDepartmentDraft({
      name: `PostableDept-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("department", draftId, "approver1", "CONFIRM CREATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts department/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createDepartmentEditDraft("dept1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("department", draftId, "approver1", "CONFIRM UPDATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts department/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createDepartmentDeactivateDraft("dept1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("department", draftId, "approver1", "CONFIRM DEACTIVATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("postApprovedDepartment throws on wrong confirm", async () => {
    const { draftId } = await service.createDepartmentDraft({ name: "x", createdBy: "u", aiSummary: "s" }) as { draftId: string };
    await expect(service.postApprovedDepartment(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedDepartment throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedDepartment("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Department create draft not found");
  });

  it("postApprovedDepartmentUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createDepartmentEditDraft("dept1", "r", {}) as { draftId: string };
    await expect(service.postApprovedDepartmentUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedDepartmentUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedDepartmentUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Department edit draft not found");
  });

  it("postApprovedDepartmentDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createDepartmentDeactivateDraft("dept1", "r", "u") as { draftId: string };
    await expect(service.postApprovedDepartmentDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedDepartmentDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedDepartmentDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Department deactivation draft not found");
  });
});

// ── Phase F: Term workflow ─────────────────────────────────────────────────────

describe("term draft workflow", () => {
  it("creates and approves a term draft", async () => {
    const { draftId } = await service.createTermDraft({
      name: "Net 60",
      termType: "STANDARD",
      dueDays: 60,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate name", async () => {
    const result = await service.createTermDraft({
      name: "Net 30",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a term draft", async () => {
    const { draftId } = await service.createTermDraft({
      name: `UpdatableTerm-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updateTermDraft(draftId, { dueDays: 45 }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updateTermDraft throws when draft not found", async () => {
    await expect(service.updateTermDraft("ghost", { name: "x" })).rejects.toThrow("Draft not found");
  });

  it("updateTermDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createTermDraft({
      name: `PostedTerm-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedTerm(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updateTermDraft(draftId, { name: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates term edit draft", async () => {
    const result = await service.createTermEditDraft("t1", "adjust days", { dueDays: 45 }) as { draftId: string };
    expect(result.draftId).toMatch(/^md_/);
  });

  it("creates term deactivation draft", async () => {
    const result = await service.createTermDeactivateDraft("t1", "retire", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.qboPayload.Active).toBe(false);
  });

  it("posts term/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createTermDraft({
      name: `PostableTerm-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("term", draftId, "approver1", "CONFIRM CREATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts term/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createTermEditDraft("t1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("term", draftId, "approver1", "CONFIRM UPDATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts term/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createTermDeactivateDraft("t1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("term", draftId, "approver1", "CONFIRM DEACTIVATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("postApprovedTerm throws on wrong confirm", async () => {
    const { draftId } = await service.createTermDraft({ name: "x", createdBy: "u", aiSummary: "s" }) as { draftId: string };
    await expect(service.postApprovedTerm(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedTerm throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedTerm("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("Term create draft not found");
  });

  it("postApprovedTermUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createTermEditDraft("t1", "r", {}) as { draftId: string };
    await expect(service.postApprovedTermUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedTermUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedTermUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("Term edit draft not found");
  });

  it("postApprovedTermDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createTermDeactivateDraft("t1", "r", "u") as { draftId: string };
    await expect(service.postApprovedTermDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedTermDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedTermDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("Term deactivation draft not found");
  });
});

// ── Phase F: Payment method workflow ──────────────────────────────────────────

describe("payment method draft workflow", () => {
  it("creates and approves a payment method draft", async () => {
    const { draftId } = await service.createPaymentMethodDraft({
      name: "Mastercard",
      type: "CREDIT_CARD",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const approval = service.approveMasterDataDraft(draftId, "approver1") as { approvalAction: string };
    expect(approval.approvalAction).toBe("approved");
  });

  it("warns on duplicate name", async () => {
    const result = await service.createPaymentMethodDraft({
      name: "Visa",
      createdBy: "user1",
      aiSummary: "Test",
    }) as { validation: { warnings: string[] } };
    expect(result.validation.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("updates a payment method draft", async () => {
    const { draftId } = await service.createPaymentMethodDraft({
      name: `UpdatablePM-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const updated = await service.updatePaymentMethodDraft(draftId, { type: "NON_CREDIT_CARD" }) as { version: number };
    expect(updated.version).toBe(2);
  });

  it("updatePaymentMethodDraft throws when draft not found", async () => {
    await expect(service.updatePaymentMethodDraft("ghost", { name: "x" })).rejects.toThrow("Draft not found");
  });

  it("updatePaymentMethodDraft throws when draft is posted", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createPaymentMethodDraft({
      name: `PostedPM-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    service.approveMasterDataDraft(draftId, "approver1");
    await service.postApprovedPaymentMethod(draftId, "approver1", "CONFIRM CREATE");
    await expect(service.updatePaymentMethodDraft(draftId, { name: "x" })).rejects.toThrow("Posted drafts cannot be edited");
  });

  it("creates payment method edit draft", async () => {
    const result = await service.createPaymentMethodEditDraft("pm1", "fix type", { type: "NON_CREDIT_CARD" }) as { draftId: string };
    expect(result.draftId).toMatch(/^md_/);
  });

  it("creates payment method deactivation draft", async () => {
    const result = await service.createPaymentMethodDeactivateDraft("pm1", "retire", "user1") as {
      draftId: string;
      qboPayload: { Active: boolean };
    };
    expect(result.qboPayload.Active).toBe(false);
  });

  it("posts payment_method/create via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createPaymentMethodDraft({
      name: `PostablePM-${Date.now()}`,
      createdBy: "user1",
      aiSummary: "Test",
    }) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("payment_method", draftId, "approver1", "CONFIRM CREATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts payment_method/edit via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createPaymentMethodEditDraft("pm1", "fix", {}) as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("payment_method", draftId, "approver1", "CONFIRM UPDATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("posts payment_method/deactivate via resolvePostFn", async () => {
    setEnv("true", "false");
    const { draftId } = await service.createPaymentMethodDeactivateDraft("pm1", "retire", "user1") as { draftId: string };
    const result = await service.approveAndPostMasterDataDraft("payment_method", draftId, "approver1", "CONFIRM DEACTIVATE") as { posted: boolean };
    expect(result.posted).toBe(true);
  });

  it("postApprovedPaymentMethod throws on wrong confirm", async () => {
    const { draftId } = await service.createPaymentMethodDraft({ name: "x", createdBy: "u", aiSummary: "s" }) as { draftId: string };
    await expect(service.postApprovedPaymentMethod(draftId, "a", "WRONG" as "CONFIRM CREATE")).rejects.toThrow("CONFIRM CREATE");
  });

  it("postApprovedPaymentMethod throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedPaymentMethod("ghost", "a", "CONFIRM CREATE")).rejects.toThrow("PaymentMethod create draft not found");
  });

  it("postApprovedPaymentMethodUpdate throws on wrong confirm", async () => {
    const { draftId } = await service.createPaymentMethodEditDraft("pm1", "r", {}) as { draftId: string };
    await expect(service.postApprovedPaymentMethodUpdate(draftId, "a", "WRONG" as "CONFIRM UPDATE")).rejects.toThrow("CONFIRM UPDATE");
  });

  it("postApprovedPaymentMethodUpdate throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedPaymentMethodUpdate("ghost", "a", "CONFIRM UPDATE")).rejects.toThrow("PaymentMethod edit draft not found");
  });

  it("postApprovedPaymentMethodDeactivation throws on wrong confirm", async () => {
    const { draftId } = await service.createPaymentMethodDeactivateDraft("pm1", "r", "u") as { draftId: string };
    await expect(service.postApprovedPaymentMethodDeactivation(draftId, "a", "WRONG" as "CONFIRM DEACTIVATE")).rejects.toThrow("CONFIRM DEACTIVATE");
  });

  it("postApprovedPaymentMethodDeactivation throws when draft not found", async () => {
    setEnv("true", "false");
    await expect(service.postApprovedPaymentMethodDeactivation("ghost", "a", "CONFIRM DEACTIVATE")).rejects.toThrow("PaymentMethod deactivation draft not found");
  });
});
