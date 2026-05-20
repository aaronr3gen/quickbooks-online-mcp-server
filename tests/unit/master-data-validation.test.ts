import { describe, expect, it } from "@jest/globals";
import { validateAccountDraft, buildAccountPayload, validateVendorDraft, buildVendorPayload, validateCustomerDraft, buildCustomerPayload } from "../../src/master-data/validation";
import { AccountDraftInput, VendorDraftInput, CustomerDraftInput } from "../../src/master-data/types";
import { AccountSummary } from "../../src/master-data/account-qbo";
import { CustomerSummary } from "../../src/master-data/customer-qbo";

const accounts: AccountSummary[] = [
  { Id: "1", Name: "Cash", AccountType: "Bank", Active: true },
  { Id: "2", Name: "Revenue", AccountType: "Income", Active: true },
  { Id: "3", Name: "Accounts Payable", AccountType: "Accounts Payable", Active: true },
];

const validAccountInput: AccountDraftInput = {
  name: "New Expense Account",
  accountType: "Expense",
  createdBy: "tester",
  aiSummary: "Test account",
};

// ── Account validation ─────────────────────────────────────────────────────

describe("validateAccountDraft", () => {
  it("accepts a valid account input", () => {
    const result = validateAccountDraft(validAccountInput, accounts);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires name", () => {
    const result = validateAccountDraft({ ...validAccountInput, name: "" }, accounts);
    expect(result.errors).toContain("Account name is required.");
    expect(result.status).toBe("invalid");
  });

  it("requires accountType", () => {
    const result = validateAccountDraft({ ...validAccountInput, accountType: "" }, accounts);
    expect(result.errors).toContain("AccountType is required.");
  });

  it("rejects unknown accountType", () => {
    const result = validateAccountDraft({ ...validAccountInput, accountType: "InvalidType" }, accounts);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("Unknown AccountType")]));
  });

  it("warns for Bank account type", () => {
    const result = validateAccountDraft({ ...validAccountInput, accountType: "Bank" }, accounts);
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("financial institution type")]));
  });

  it("warns for Credit Card account type", () => {
    const result = validateAccountDraft({ ...validAccountInput, accountType: "Credit Card" }, accounts);
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("financial institution type")]));
  });

  it("blocks AccountType change on edit draft", () => {
    const result = validateAccountDraft(
      { ...validAccountInput, accountType: "Income" },
      accounts,
      { originalAccountType: "Expense" },
    );
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("Changing AccountType")]));
  });

  it("allows AccountType unchanged on edit draft", () => {
    const result = validateAccountDraft(
      { ...validAccountInput, accountType: "Expense" },
      accounts,
      { originalAccountType: "Expense" },
    );
    expect(result.errors).toEqual([]);
  });

  it("errors when parentRef does not exist", () => {
    const result = validateAccountDraft(
      { ...validAccountInput, parentRef: { value: "999" } },
      accounts,
    );
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("parentRef.value")]));
  });

  it("passes when parentRef exists", () => {
    const result = validateAccountDraft(
      { ...validAccountInput, accountType: "Expense", parentRef: { value: "1" } },
      accounts,
    );
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate name", () => {
    const result = validateAccountDraft(validAccountInput, accounts, { duplicateName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildAccountPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildAccountPayload(validAccountInput);
    expect(payload.Name).toBe("New Expense Account");
    expect(payload.AccountType).toBe("Expense");
    expect(payload).not.toHaveProperty("AccountSubType");
    expect(payload).not.toHaveProperty("Description");
  });

  it("includes optional fields when supplied", () => {
    const payload = buildAccountPayload({
      ...validAccountInput,
      accountSubType: "OtherExpense",
      description: "Test desc",
      parentRef: { value: "1", name: "Cash" },
      currencyRef: "USD",
    });
    expect(payload.AccountSubType).toBe("OtherExpense");
    expect(payload.Description).toBe("Test desc");
    expect(payload.ParentRef).toEqual({ value: "1", name: "Cash" });
    expect(payload.CurrencyRef).toEqual({ value: "USD" });
  });
});

// ── Vendor validation ──────────────────────────────────────────────────────

const validVendorInput: VendorDraftInput = {
  displayName: "Acme Corp",
  createdBy: "tester",
  aiSummary: "New vendor",
};

describe("validateVendorDraft", () => {
  it("accepts a valid vendor input", () => {
    const result = validateVendorDraft(validVendorInput);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires displayName", () => {
    const result = validateVendorDraft({ ...validVendorInput, displayName: "" });
    expect(result.errors).toContain("Vendor DisplayName is required.");
    expect(result.status).toBe("invalid");
  });

  it("rejects invalid email format", () => {
    const result = validateVendorDraft({ ...validVendorInput, email: "not-an-email" });
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("not a valid email address")]));
  });

  it("accepts valid email", () => {
    const result = validateVendorDraft({ ...validVendorInput, email: "vendor@example.com" });
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate displayName", () => {
    const result = validateVendorDraft(validVendorInput, { duplicateDisplayName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildVendorPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildVendorPayload(validVendorInput);
    expect(payload.DisplayName).toBe("Acme Corp");
    expect(payload).not.toHaveProperty("CompanyName");
    expect(payload).not.toHaveProperty("PrimaryEmailAddr");
  });

  it("produces empty address fields when billAddr is present but sub-fields are absent", () => {
    const payload = buildVendorPayload({ ...validVendorInput, billAddr: {} });
    const addr = payload.BillAddr as Record<string, unknown>;
    expect(addr).toBeDefined();
    expect(addr).not.toHaveProperty("Line1");
    expect(addr).not.toHaveProperty("City");
  });

  it("includes all optional fields when supplied", () => {
    const payload = buildVendorPayload({
      ...validVendorInput,
      companyName: "Acme Inc",
      email: "vendor@acme.com",
      phone: "555-1234",
      website: "https://acme.com",
      currencyRef: "USD",
      notes: "Key supplier",
      billAddr: {
        line1: "123 Main St",
        city: "Springfield",
        countrySubDivisionCode: "IL",
        postalCode: "62701",
        country: "US",
      },
    });
    expect(payload.CompanyName).toBe("Acme Inc");
    expect(payload.PrimaryEmailAddr).toEqual({ Address: "vendor@acme.com" });
    expect(payload.PrimaryPhone).toEqual({ FreeFormNumber: "555-1234" });
    expect(payload.WebAddr).toEqual({ URI: "https://acme.com" });
    expect(payload.CurrencyRef).toEqual({ value: "USD" });
    expect(payload.Notes).toBe("Key supplier");
    const addr = payload.BillAddr as Record<string, unknown>;
    expect(addr.Line1).toBe("123 Main St");
    expect(addr.City).toBe("Springfield");
    expect(addr.CountrySubDivisionCode).toBe("IL");
    expect(addr.PostalCode).toBe("62701");
    expect(addr.Country).toBe("US");
  });
});

// ── Customer validation ────────────────────────────────────────────────────

const customers: CustomerSummary[] = [
  { Id: "c1", DisplayName: "Existing Customer", Active: true },
];

const validCustomerInput: CustomerDraftInput = {
  displayName: "New Customer",
  createdBy: "tester",
  aiSummary: "New customer",
};

describe("validateCustomerDraft", () => {
  it("accepts a valid customer input", () => {
    const result = validateCustomerDraft(validCustomerInput, customers);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires displayName", () => {
    const result = validateCustomerDraft({ ...validCustomerInput, displayName: "" }, customers);
    expect(result.errors).toContain("Customer DisplayName is required.");
    expect(result.status).toBe("invalid");
  });

  it("rejects invalid email format", () => {
    const result = validateCustomerDraft({ ...validCustomerInput, email: "bad" }, customers);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("not a valid email address")]));
  });

  it("accepts valid email", () => {
    const result = validateCustomerDraft({ ...validCustomerInput, email: "cust@example.com" }, customers);
    expect(result.errors).toEqual([]);
  });

  it("errors when parentRef does not match existing customer", () => {
    const result = validateCustomerDraft(
      { ...validCustomerInput, parentRef: { value: "c999" } },
      customers,
    );
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("parentRef.value")]));
  });

  it("passes when parentRef matches an existing customer", () => {
    const result = validateCustomerDraft(
      { ...validCustomerInput, parentRef: { value: "c1" } },
      customers,
    );
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate displayName", () => {
    const result = validateCustomerDraft(validCustomerInput, customers, { duplicateDisplayName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildCustomerPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildCustomerPayload(validCustomerInput);
    expect(payload.DisplayName).toBe("New Customer");
    expect(payload).not.toHaveProperty("CompanyName");
  });

  it("includes parentRef when supplied", () => {
    const payload = buildCustomerPayload({ ...validCustomerInput, parentRef: { value: "c1", name: "Existing Customer" } });
    expect(payload.ParentRef).toEqual({ value: "c1", name: "Existing Customer" });
  });

  it("produces empty address fields when billAddr is present but sub-fields are absent", () => {
    const payload = buildCustomerPayload({ ...validCustomerInput, billAddr: {} });
    const addr = payload.BillAddr as Record<string, unknown>;
    expect(addr).toBeDefined();
    expect(addr).not.toHaveProperty("Line1");
    expect(addr).not.toHaveProperty("City");
  });

  it("includes all billing address fields", () => {
    const payload = buildCustomerPayload({
      ...validCustomerInput,
      email: "cust@example.com",
      phone: "555-9999",
      website: "https://example.com",
      currencyRef: "EUR",
      notes: "VIP",
      billAddr: {
        line1: "456 Oak Ave",
        city: "Shelbyville",
        countrySubDivisionCode: "TX",
        postalCode: "12345",
        country: "US",
      },
    });
    const addr = payload.BillAddr as Record<string, unknown>;
    expect(addr.Line1).toBe("456 Oak Ave");
    expect(addr.City).toBe("Shelbyville");
    expect(addr.CountrySubDivisionCode).toBe("TX");
    expect(addr.PostalCode).toBe("12345");
    expect(addr.Country).toBe("US");
    expect(payload.PrimaryEmailAddr).toEqual({ Address: "cust@example.com" });
    expect(payload.PrimaryPhone).toEqual({ FreeFormNumber: "555-9999" });
    expect(payload.WebAddr).toEqual({ URI: "https://example.com" });
    expect(payload.CurrencyRef).toEqual({ value: "EUR" });
    expect(payload.Notes).toBe("VIP");
  });
});
