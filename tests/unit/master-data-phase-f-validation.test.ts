import { describe, expect, it } from "@jest/globals";
import {
  validateClassDraft, buildClassPayload,
  validateDepartmentDraft, buildDepartmentPayload,
  validateTermDraft, buildTermPayload,
  validatePaymentMethodDraft, buildPaymentMethodPayload,
} from "../../src/master-data/validation";
import { ClassDraftInput, DepartmentDraftInput, TermDraftInput, PaymentMethodDraftInput } from "../../src/master-data/types";
import { ClassSummary } from "../../src/master-data/class-qbo";
import { DepartmentSummary } from "../../src/master-data/department-qbo";

// ── Test fixtures ─────────────────────────────────────────────────────────────

const classes: ClassSummary[] = [
  { Id: "cl1", Name: "Marketing", Active: true },
  { Id: "cl2", Name: "Engineering", Active: true },
];

const departments: DepartmentSummary[] = [
  { Id: "dept1", Name: "Sales", Active: true },
  { Id: "dept2", Name: "Finance", Active: true },
];

const validClassInput: ClassDraftInput = {
  name: "New Class",
  createdBy: "tester",
  aiSummary: "Test class",
};

const validDeptInput: DepartmentDraftInput = {
  name: "New Department",
  createdBy: "tester",
  aiSummary: "Test department",
};

const validTermInput: TermDraftInput = {
  name: "Net 30",
  termType: "STANDARD",
  dueDays: 30,
  discountDays: 10,
  discountPercent: 2,
  createdBy: "tester",
  aiSummary: "Standard net 30",
};

const validPmInput: PaymentMethodDraftInput = {
  name: "Visa",
  type: "CREDIT_CARD",
  createdBy: "tester",
  aiSummary: "Visa credit card",
};

// ── Class validation ───────────────────────────────────────────────────────────

describe("validateClassDraft", () => {
  it("accepts a valid class input", () => {
    const result = validateClassDraft(validClassInput, classes);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires name", () => {
    const result = validateClassDraft({ ...validClassInput, name: "" }, classes);
    expect(result.errors).toContain("Class name is required.");
    expect(result.status).toBe("invalid");
  });

  it("errors when parentRef does not exist", () => {
    const result = validateClassDraft({ ...validClassInput, parentRef: { value: "cl999" } }, classes);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("parentRef.value")]));
  });

  it("passes when parentRef exists", () => {
    const result = validateClassDraft({ ...validClassInput, parentRef: { value: "cl1" } }, classes);
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate name", () => {
    const result = validateClassDraft(validClassInput, classes, { duplicateName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildClassPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildClassPayload({ name: "Marketing", createdBy: "t", aiSummary: "s" });
    expect(payload.Name).toBe("Marketing");
    expect(payload).not.toHaveProperty("SubClass");
    expect(payload).not.toHaveProperty("ParentRef");
  });

  it("includes subClass and parentRef when supplied", () => {
    const payload = buildClassPayload({
      ...validClassInput,
      subClass: true,
      parentRef: { value: "cl1", name: "Marketing" },
    });
    expect(payload.SubClass).toBe(true);
    expect(payload.ParentRef).toEqual({ value: "cl1", name: "Marketing" });
  });

  it("includes subClass=false", () => {
    const payload = buildClassPayload({ ...validClassInput, subClass: false });
    expect(payload.SubClass).toBe(false);
  });
});

// ── Department validation ──────────────────────────────────────────────────────

describe("validateDepartmentDraft", () => {
  it("accepts a valid department input", () => {
    const result = validateDepartmentDraft(validDeptInput, departments);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires name", () => {
    const result = validateDepartmentDraft({ ...validDeptInput, name: "" }, departments);
    expect(result.errors).toContain("Department name is required.");
    expect(result.status).toBe("invalid");
  });

  it("errors when parentRef does not exist", () => {
    const result = validateDepartmentDraft({ ...validDeptInput, parentRef: { value: "d999" } }, departments);
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("parentRef.value")]));
  });

  it("passes when parentRef exists", () => {
    const result = validateDepartmentDraft({ ...validDeptInput, parentRef: { value: "dept1" } }, departments);
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate name", () => {
    const result = validateDepartmentDraft(validDeptInput, departments, { duplicateName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildDepartmentPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildDepartmentPayload({ name: "Sales", createdBy: "t", aiSummary: "s" });
    expect(payload.Name).toBe("Sales");
    expect(payload).not.toHaveProperty("SubDepartment");
    expect(payload).not.toHaveProperty("ParentRef");
  });

  it("includes subDepartment and parentRef when supplied", () => {
    const payload = buildDepartmentPayload({
      ...validDeptInput,
      subDepartment: true,
      parentRef: { value: "dept1", name: "Sales" },
    });
    expect(payload.SubDepartment).toBe(true);
    expect(payload.ParentRef).toEqual({ value: "dept1", name: "Sales" });
  });

  it("includes subDepartment=false", () => {
    const payload = buildDepartmentPayload({ ...validDeptInput, subDepartment: false });
    expect(payload.SubDepartment).toBe(false);
  });
});

// ── Term validation ────────────────────────────────────────────────────────────

describe("validateTermDraft", () => {
  it("accepts a valid term input", () => {
    const result = validateTermDraft(validTermInput);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires name", () => {
    const result = validateTermDraft({ ...validTermInput, name: "" });
    expect(result.errors).toContain("Term name is required.");
    expect(result.status).toBe("invalid");
  });

  it("rejects unknown termType", () => {
    const result = validateTermDraft({ ...validTermInput, termType: "QUARTERLY" });
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("Unknown term Type")]));
  });

  it("accepts valid termType DATE_DRIVEN", () => {
    const result = validateTermDraft({ ...validTermInput, termType: "DATE_DRIVEN" });
    expect(result.errors).toEqual([]);
  });

  it("rejects negative dueDays", () => {
    const result = validateTermDraft({ ...validTermInput, dueDays: -1 });
    expect(result.errors).toContain("DueDays must be a non-negative integer.");
  });

  it("accepts zero dueDays", () => {
    const result = validateTermDraft({ ...validTermInput, dueDays: 0, discountDays: 0 });
    expect(result.errors).toEqual([]);
  });

  it("rejects negative discountDays", () => {
    const result = validateTermDraft({ ...validTermInput, discountDays: -5 });
    expect(result.errors).toContain("DiscountDays must be a non-negative integer.");
  });

  it("rejects discountPercent below 0", () => {
    const result = validateTermDraft({ ...validTermInput, discountPercent: -1 });
    expect(result.errors).toContain("DiscountPercent must be between 0 and 100.");
  });

  it("rejects discountPercent above 100", () => {
    const result = validateTermDraft({ ...validTermInput, discountPercent: 101 });
    expect(result.errors).toContain("DiscountPercent must be between 0 and 100.");
  });

  it("rejects discountDays exceeding dueDays", () => {
    const result = validateTermDraft({ ...validTermInput, dueDays: 10, discountDays: 15 });
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("should not exceed DueDays")]));
  });

  it("allows discountDays equal to dueDays", () => {
    const result = validateTermDraft({ ...validTermInput, dueDays: 10, discountDays: 10 });
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate name", () => {
    const result = validateTermDraft(validTermInput, { duplicateName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });

  it("validates without optional fields", () => {
    const result = validateTermDraft({ name: "Net 15", createdBy: "t", aiSummary: "s" });
    expect(result.errors).toEqual([]);
  });
});

describe("buildTermPayload", () => {
  it("builds minimal payload", () => {
    const payload = buildTermPayload({ name: "Net 15", createdBy: "t", aiSummary: "s" });
    expect(payload.Name).toBe("Net 15");
    expect(payload).not.toHaveProperty("Type");
    expect(payload).not.toHaveProperty("DueDays");
  });

  it("includes all optional fields when supplied", () => {
    const payload = buildTermPayload(validTermInput);
    expect(payload.Type).toBe("STANDARD");
    expect(payload.DueDays).toBe(30);
    expect(payload.DiscountDays).toBe(10);
    expect(payload.DiscountPercent).toBe(2);
  });
});

// ── Payment method validation ──────────────────────────────────────────────────

describe("validatePaymentMethodDraft", () => {
  it("accepts a valid payment method input", () => {
    const result = validatePaymentMethodDraft(validPmInput);
    expect(result.errors).toEqual([]);
    expect(result.status).toBe("valid");
  });

  it("requires name", () => {
    const result = validatePaymentMethodDraft({ ...validPmInput, name: "" });
    expect(result.errors).toContain("Payment method name is required.");
    expect(result.status).toBe("invalid");
  });

  it("rejects unknown type", () => {
    const result = validatePaymentMethodDraft({ ...validPmInput, type: "CRYPTO" });
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining("Unknown payment method Type")]));
  });

  it("accepts NON_CREDIT_CARD type", () => {
    const result = validatePaymentMethodDraft({ ...validPmInput, type: "NON_CREDIT_CARD" });
    expect(result.errors).toEqual([]);
  });

  it("accepts no type", () => {
    const result = validatePaymentMethodDraft({ name: "Cash", createdBy: "t", aiSummary: "s" });
    expect(result.errors).toEqual([]);
  });

  it("warns on duplicate name", () => {
    const result = validatePaymentMethodDraft(validPmInput, { duplicateName: true });
    expect(result.warnings).toEqual(expect.arrayContaining([expect.stringContaining("already exists")]));
  });
});

describe("buildPaymentMethodPayload", () => {
  it("builds minimal payload without type", () => {
    const payload = buildPaymentMethodPayload({ name: "Cash", createdBy: "t", aiSummary: "s" });
    expect(payload.Name).toBe("Cash");
    expect(payload).not.toHaveProperty("Type");
  });

  it("includes type when supplied", () => {
    const payload = buildPaymentMethodPayload(validPmInput);
    expect(payload.Name).toBe("Visa");
    expect(payload.Type).toBe("CREDIT_CARD");
  });
});
