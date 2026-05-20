import {
  AccountDraftInput,
  ClassDraftInput,
  CustomerDraftInput,
  DepartmentDraftInput,
  MasterDataValidationResult,
  PaymentMethodDraftInput,
  TermDraftInput,
  VendorDraftInput,
} from "./types.js";
import { AccountSummary } from "./account-qbo.js";
import { ClassSummary } from "./class-qbo.js";
import { CustomerSummary } from "./customer-qbo.js";
import { DepartmentSummary } from "./department-qbo.js";
import { PaymentMethodSummary } from "./payment-method-qbo.js";
import { TermSummary } from "./term-qbo.js";
import { VendorSummary } from "./vendor-qbo.js";

// QBO account types that require extra caution.
const SENSITIVE_ACCOUNT_TYPES = new Set(["Bank", "Credit Card"]);

// Known valid QBO AccountType values.
const VALID_ACCOUNT_TYPES = new Set([
  "Bank",
  "Accounts Receivable",
  "Other Current Asset",
  "Fixed Asset",
  "Other Asset",
  "Accounts Payable",
  "Credit Card",
  "Other Current Liability",
  "Long Term Liability",
  "Equity",
  "Income",
  "Cost of Goods Sold",
  "Expense",
  "Other Income",
  "Other Expense",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── Account validation ─────────────────────────────────────────────────────

export function validateAccountDraft(
  input: AccountDraftInput,
  existingAccounts: AccountSummary[],
  options: {
    originalAccountType?: string;
    duplicateName?: boolean;
  } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name || input.name.trim() === "") {
    errors.push("Account name is required.");
  }

  if (!input.accountType || input.accountType.trim() === "") {
    errors.push("AccountType is required.");
  } else if (!VALID_ACCOUNT_TYPES.has(input.accountType)) {
    errors.push(`Unknown AccountType "${input.accountType}". Must be one of: ${[...VALID_ACCOUNT_TYPES].join(", ")}.`);
  } else if (SENSITIVE_ACCOUNT_TYPES.has(input.accountType)) {
    warnings.push(`AccountType "${input.accountType}" is a financial institution type. Verify the account details carefully.`);
  }

  if (options.originalAccountType && input.accountType && input.accountType !== options.originalAccountType) {
    errors.push(`Changing AccountType from "${options.originalAccountType}" to "${input.accountType}" is not supported. QBO does not allow AccountType changes on existing accounts.`);
  }

  if (input.parentRef?.value) {
    const parentExists = existingAccounts.some((a) => a.Id === input.parentRef!.value);
    if (!parentExists) {
      errors.push(`parentRef.value "${input.parentRef.value}" does not match an existing QBO account Id.`);
    }
  }

  if (options.duplicateName) {
    warnings.push(`An account with the name "${input.name}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildAccountPayload(input: AccountDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    Name: input.name.trim(),
    AccountType: input.accountType,
  };
  if (input.accountSubType) payload.AccountSubType = input.accountSubType;
  if (input.description) payload.Description = input.description;
  if (input.parentRef) payload.ParentRef = input.parentRef;
  if (input.currencyRef) payload.CurrencyRef = { value: input.currencyRef };
  return payload;
}

// ── Vendor validation ──────────────────────────────────────────────────────

export function validateVendorDraft(
  input: VendorDraftInput,
  options: { duplicateDisplayName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.displayName || input.displayName.trim() === "") {
    errors.push("Vendor DisplayName is required.");
  }

  if (input.email && !EMAIL_RE.test(input.email)) {
    errors.push(`Email "${input.email}" is not a valid email address.`);
  }

  if (options.duplicateDisplayName) {
    warnings.push(`A vendor with DisplayName "${input.displayName}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildVendorPayload(input: VendorDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    DisplayName: input.displayName.trim(),
  };
  if (input.companyName) payload.CompanyName = input.companyName;
  if (input.email) payload.PrimaryEmailAddr = { Address: input.email };
  if (input.phone) payload.PrimaryPhone = { FreeFormNumber: input.phone };
  if (input.website) payload.WebAddr = { URI: input.website };
  if (input.currencyRef) payload.CurrencyRef = { value: input.currencyRef };
  if (input.notes) payload.Notes = input.notes;
  if (input.billAddr) {
    payload.BillAddr = {
      ...(input.billAddr.line1 ? { Line1: input.billAddr.line1 } : {}),
      ...(input.billAddr.city ? { City: input.billAddr.city } : {}),
      ...(input.billAddr.countrySubDivisionCode ? { CountrySubDivisionCode: input.billAddr.countrySubDivisionCode } : {}),
      ...(input.billAddr.postalCode ? { PostalCode: input.billAddr.postalCode } : {}),
      ...(input.billAddr.country ? { Country: input.billAddr.country } : {}),
    };
  }
  return payload;
}

// ── Customer validation ────────────────────────────────────────────────────

export function validateCustomerDraft(
  input: CustomerDraftInput,
  existingCustomers: CustomerSummary[],
  options: { duplicateDisplayName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.displayName || input.displayName.trim() === "") {
    errors.push("Customer DisplayName is required.");
  }

  if (input.email && !EMAIL_RE.test(input.email)) {
    errors.push(`Email "${input.email}" is not a valid email address.`);
  }

  if (input.parentRef?.value) {
    const parentExists = existingCustomers.some((c) => c.Id === input.parentRef!.value);
    if (!parentExists) {
      errors.push(`parentRef.value "${input.parentRef.value}" does not match an existing QBO customer Id.`);
    }
  }

  if (options.duplicateDisplayName) {
    warnings.push(`A customer with DisplayName "${input.displayName}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

// ── Class validation ───────────────────────────────────────────────────────

export function validateClassDraft(
  input: ClassDraftInput,
  existingClasses: ClassSummary[],
  options: { duplicateName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name || input.name.trim() === "") {
    errors.push("Class name is required.");
  }

  if (input.parentRef?.value) {
    const parentExists = existingClasses.some((c) => c.Id === input.parentRef!.value);
    if (!parentExists) {
      errors.push(`parentRef.value "${input.parentRef.value}" does not match an existing QBO class Id.`);
    }
  }

  if (options.duplicateName) {
    warnings.push(`A class with the name "${input.name}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildClassPayload(input: ClassDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = { Name: input.name.trim() };
  if (input.subClass !== undefined) payload.SubClass = input.subClass;
  if (input.parentRef) payload.ParentRef = input.parentRef;
  return payload;
}

// ── Department validation ──────────────────────────────────────────────────

export function validateDepartmentDraft(
  input: DepartmentDraftInput,
  existingDepartments: DepartmentSummary[],
  options: { duplicateName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name || input.name.trim() === "") {
    errors.push("Department name is required.");
  }

  if (input.parentRef?.value) {
    const parentExists = existingDepartments.some((d) => d.Id === input.parentRef!.value);
    if (!parentExists) {
      errors.push(`parentRef.value "${input.parentRef.value}" does not match an existing QBO department Id.`);
    }
  }

  if (options.duplicateName) {
    warnings.push(`A department with the name "${input.name}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildDepartmentPayload(input: DepartmentDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = { Name: input.name.trim() };
  if (input.subDepartment !== undefined) payload.SubDepartment = input.subDepartment;
  if (input.parentRef) payload.ParentRef = input.parentRef;
  return payload;
}

// ── Term validation ────────────────────────────────────────────────────────

const VALID_TERM_TYPES = new Set(["STANDARD", "DATE_DRIVEN"]);

export function validateTermDraft(
  input: TermDraftInput,
  options: { duplicateName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name || input.name.trim() === "") {
    errors.push("Term name is required.");
  }

  if (input.termType !== undefined && !VALID_TERM_TYPES.has(input.termType)) {
    errors.push(`Unknown term Type "${input.termType}". Must be one of: ${[...VALID_TERM_TYPES].join(", ")}.`);
  }

  if (input.dueDays !== undefined && input.dueDays < 0) {
    errors.push("DueDays must be a non-negative integer.");
  }

  if (input.discountDays !== undefined && input.discountDays < 0) {
    errors.push("DiscountDays must be a non-negative integer.");
  }

  if (input.discountPercent !== undefined && (input.discountPercent < 0 || input.discountPercent > 100)) {
    errors.push("DiscountPercent must be between 0 and 100.");
  }

  if (
    input.discountDays !== undefined &&
    input.dueDays !== undefined &&
    input.discountDays > input.dueDays
  ) {
    errors.push(`DiscountDays (${input.discountDays}) should not exceed DueDays (${input.dueDays}).`);
  }

  if (options.duplicateName) {
    warnings.push(`A term with the name "${input.name}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildTermPayload(input: TermDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = { Name: input.name.trim() };
  if (input.termType !== undefined) payload.Type = input.termType;
  if (input.dueDays !== undefined) payload.DueDays = input.dueDays;
  if (input.discountDays !== undefined) payload.DiscountDays = input.discountDays;
  if (input.discountPercent !== undefined) payload.DiscountPercent = input.discountPercent;
  return payload;
}

// ── Payment method validation ──────────────────────────────────────────────

const VALID_PAYMENT_METHOD_TYPES = new Set(["CREDIT_CARD", "NON_CREDIT_CARD"]);

export function validatePaymentMethodDraft(
  input: PaymentMethodDraftInput,
  options: { duplicateName?: boolean } = {},
): MasterDataValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input.name || input.name.trim() === "") {
    errors.push("Payment method name is required.");
  }

  if (input.type !== undefined && !VALID_PAYMENT_METHOD_TYPES.has(input.type)) {
    errors.push(`Unknown payment method Type "${input.type}". Must be one of: ${[...VALID_PAYMENT_METHOD_TYPES].join(", ")}.`);
  }

  if (options.duplicateName) {
    warnings.push(`A payment method with the name "${input.name}" already exists in QBO.`);
  }

  return { status: errors.length === 0 ? "valid" : "invalid", warnings, errors };
}

export function buildPaymentMethodPayload(input: PaymentMethodDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = { Name: input.name.trim() };
  if (input.type !== undefined) payload.Type = input.type;
  return payload;
}

// ── Customer payload ───────────────────────────────────────────────────────

export function buildCustomerPayload(input: CustomerDraftInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    DisplayName: input.displayName.trim(),
  };
  if (input.companyName) payload.CompanyName = input.companyName;
  if (input.email) payload.PrimaryEmailAddr = { Address: input.email };
  if (input.phone) payload.PrimaryPhone = { FreeFormNumber: input.phone };
  if (input.website) payload.WebAddr = { URI: input.website };
  if (input.currencyRef) payload.CurrencyRef = { value: input.currencyRef };
  if (input.notes) payload.Notes = input.notes;
  if (input.parentRef) payload.ParentRef = input.parentRef;
  if (input.billAddr) {
    payload.BillAddr = {
      ...(input.billAddr.line1 ? { Line1: input.billAddr.line1 } : {}),
      ...(input.billAddr.city ? { City: input.billAddr.city } : {}),
      ...(input.billAddr.countrySubDivisionCode ? { CountrySubDivisionCode: input.billAddr.countrySubDivisionCode } : {}),
      ...(input.billAddr.postalCode ? { PostalCode: input.billAddr.postalCode } : {}),
      ...(input.billAddr.country ? { Country: input.billAddr.country } : {}),
    };
  }
  return payload;
}
