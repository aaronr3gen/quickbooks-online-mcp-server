import crypto from "crypto";
import { masterDataStore } from "./store.js";
import {
  AccountDraftInput,
  ClassDraftInput,
  CustomerDraftInput,
  DepartmentDraftInput,
  MasterDataDraftRecord,
  MasterDataEntityType,
  PaymentMethodDraftInput,
  TermDraftInput,
  VendorDraftInput,
} from "./types.js";
import {
  buildAccountPayload,
  buildClassPayload,
  buildCustomerPayload,
  buildDepartmentPayload,
  buildPaymentMethodPayload,
  buildTermPayload,
  buildVendorPayload,
  validateAccountDraft,
  validateClassDraft,
  validateCustomerDraft,
  validateDepartmentDraft,
  validatePaymentMethodDraft,
  validateTermDraft,
  validateVendorDraft,
} from "./validation.js";
import * as accountQbo from "./account-qbo.js";
import * as classQbo from "./class-qbo.js";
import * as customerQbo from "./customer-qbo.js";
import * as departmentQbo from "./department-qbo.js";
import * as paymentMethodQbo from "./payment-method-qbo.js";
import * as termQbo from "./term-qbo.js";
import * as vendorQbo from "./vendor-qbo.js";
import { stableStringify } from "../journal/validation.js";

function now(): string {
  return new Date().toISOString();
}

function payloadHash(payload: Record<string, unknown>): string {
  return crypto.createHash("sha256").update(stableStringify(payload)).digest("hex");
}

function requireWritesEnabled(): void {
  if (process.env.SAFE_MODE === "true") throw new Error("SAFE_MODE=true disables all QBO write operations.");
  if (process.env.ENABLE_QBO_WRITES !== "true") throw new Error("ENABLE_QBO_WRITES must be true for QBO write operations.");
}

// ── Account ────────────────────────────────────────────────────────────────

export async function createAccountDraft(input: AccountDraftInput): Promise<unknown> {
  const accounts = await accountQbo.listAccounts();
  const duplicateName = accounts.some((a) => a.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateAccountDraft(input, accounts, { duplicateName });
  const qboPayload = buildAccountPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "account",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateAccountDraft(draftId: string, patch: Partial<AccountDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as AccountDraftInput;
  const input: AccountDraftInput = { ...before, ...patch };
  const accounts = await accountQbo.listAccounts();
  const duplicateName = accounts.some((a) => a.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const originalAccountType = draft.draftType === "edit" ? (draft.originalSnapshot as { AccountType?: string } | undefined)?.AccountType : undefined;
  const validation = validateAccountDraft(input, accounts, { duplicateName, originalAccountType });
  const qboPayload = buildAccountPayload(input);
  const updated: MasterDataDraftRecord = {
    ...draft,
    input,
    validation,
    qboPayload,
    version: draft.version + 1,
    status: "draft",
    updatedAt: now(),
  };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createAccountEditDraft(qboAccountId: string, editReason: string, patch: Partial<AccountDraftInput>): Promise<unknown> {
  const original = await accountQbo.getAccount(qboAccountId);
  const baseInput: AccountDraftInput = {
    name: (original as { Name: string }).Name,
    accountType: (original as { AccountType: string }).AccountType,
    accountSubType: (original as { AccountSubType?: string }).AccountSubType,
    description: (original as { Description?: string }).Description,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Account.",
    ...patch,
  };
  const accounts = await accountQbo.listAccounts();
  const originalAccountType = (original as { AccountType?: string }).AccountType;
  const validation = validateAccountDraft(baseInput, accounts, { originalAccountType });
  const qboPayload = buildAccountPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "account",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboAccountId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createAccountDeactivateDraft(qboAccountId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await accountQbo.getAccount(qboAccountId);
  const input: AccountDraftInput = {
    name: (original as { Name: string }).Name,
    accountType: (original as { AccountType: string }).AccountType,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Account ${qboAccountId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the account. QBO may still show the account on historical reports."], errors: [] };
  const qboPayload = { Id: qboAccountId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "account",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboAccountId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

// ── Vendor ─────────────────────────────────────────────────────────────────

export async function createVendorDraft(input: VendorDraftInput): Promise<unknown> {
  const vendors = await vendorQbo.listVendors();
  const duplicateDisplayName = vendors.some((v) => v.DisplayName?.toLowerCase() === input.displayName.trim().toLowerCase());
  const validation = validateVendorDraft(input, { duplicateDisplayName });
  const qboPayload = buildVendorPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "vendor",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateVendorDraft(draftId: string, patch: Partial<VendorDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as VendorDraftInput;
  const input: VendorDraftInput = { ...before, ...patch };
  const vendors = await vendorQbo.listVendors();
  const duplicateDisplayName = vendors.some((v) => v.DisplayName?.toLowerCase() === input.displayName.trim().toLowerCase());
  const validation = validateVendorDraft(input, { duplicateDisplayName });
  const qboPayload = buildVendorPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createVendorEditDraft(qboVendorId: string, editReason: string, patch: Partial<VendorDraftInput>): Promise<unknown> {
  const original = await vendorQbo.getVendor(qboVendorId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: VendorDraftInput = {
    displayName: o.DisplayName as string,
    companyName: o.CompanyName as string | undefined,
    email: (o.PrimaryEmailAddr as { Address?: string } | undefined)?.Address,
    phone: (o.PrimaryPhone as { FreeFormNumber?: string } | undefined)?.FreeFormNumber,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Vendor.",
    ...patch,
  };
  const vendors = await vendorQbo.listVendors();
  const duplicateDisplayName = vendors.some((v) => v.DisplayName?.toLowerCase() === baseInput.displayName.trim().toLowerCase() && v.Id !== qboVendorId);
  const validation = validateVendorDraft(baseInput, { duplicateDisplayName });
  const qboPayload = buildVendorPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "vendor",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboVendorId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createVendorDeactivateDraft(qboVendorId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await vendorQbo.getVendor(qboVendorId);
  const o = original as unknown as Record<string, unknown>;
  const input: VendorDraftInput = {
    displayName: o.DisplayName as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Vendor ${qboVendorId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the vendor."], errors: [] };
  const qboPayload = { Id: qboVendorId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "vendor",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboVendorId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

// ── Customer ───────────────────────────────────────────────────────────────

export async function createCustomerDraft(input: CustomerDraftInput): Promise<unknown> {
  const customers = await customerQbo.listCustomers();
  const duplicateDisplayName = customers.some((c) => c.DisplayName?.toLowerCase() === input.displayName.trim().toLowerCase());
  const validation = validateCustomerDraft(input, customers, { duplicateDisplayName });
  const qboPayload = buildCustomerPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "customer",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateCustomerDraft(draftId: string, patch: Partial<CustomerDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as CustomerDraftInput;
  const input: CustomerDraftInput = { ...before, ...patch };
  const customers = await customerQbo.listCustomers();
  const duplicateDisplayName = customers.some((c) => c.DisplayName?.toLowerCase() === input.displayName.trim().toLowerCase());
  const validation = validateCustomerDraft(input, customers, { duplicateDisplayName });
  const qboPayload = buildCustomerPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createCustomerEditDraft(qboCustomerId: string, editReason: string, patch: Partial<CustomerDraftInput>): Promise<unknown> {
  const original = await customerQbo.getCustomer(qboCustomerId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: CustomerDraftInput = {
    displayName: o.DisplayName as string,
    companyName: o.CompanyName as string | undefined,
    email: (o.PrimaryEmailAddr as { Address?: string } | undefined)?.Address,
    phone: (o.PrimaryPhone as { FreeFormNumber?: string } | undefined)?.FreeFormNumber,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Customer.",
    ...patch,
  };
  const customers = await customerQbo.listCustomers();
  const duplicateDisplayName = customers.some((c) => c.DisplayName?.toLowerCase() === baseInput.displayName.trim().toLowerCase() && c.Id !== qboCustomerId);
  const validation = validateCustomerDraft(baseInput, customers, { duplicateDisplayName });
  const qboPayload = buildCustomerPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "customer",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboCustomerId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createCustomerDeactivateDraft(qboCustomerId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await customerQbo.getCustomer(qboCustomerId);
  const o = original as unknown as Record<string, unknown>;
  const input: CustomerDraftInput = {
    displayName: o.DisplayName as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Customer ${qboCustomerId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the customer."], errors: [] };
  const qboPayload = { Id: qboCustomerId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "customer",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboCustomerId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

// ── Generic approve / reject / get ────────────────────────────────────────

export function getMasterDataDraft(draftId: string): unknown {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  return { ...draft, approval: masterDataStore.getApproval(draftId) };
}

export function approveMasterDataDraft(draftId: string, approvedBy: string, approvalNote?: string): unknown {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.validation.errors.length > 0) throw new Error("Cannot approve a draft with blocking validation errors.");
  if (draft.status === "rejected") throw new Error("Draft has been rejected. Update the draft to create a new version before approving.");
  const approval = {
    draftId,
    approvedBy,
    approvalNote,
    approvedAt: now(),
    draftVersion: draft.version,
    payloadHash: payloadHash(draft.qboPayload),
    source: "claude",
    approvalAction: "approved" as const,
  };
  masterDataStore.addApproval(approval);
  masterDataStore.upsertDraft({ ...draft, status: "approved", updatedAt: approval.approvedAt });
  return approval;
}

export function rejectMasterDataDraft(draftId: string, rejectedBy: string, rejectionReason?: string): unknown {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Cannot reject a draft that has already been posted.");
  const rejection = {
    draftId,
    rejectedBy,
    rejectionReason,
    rejectedAt: now(),
    draftVersion: draft.version,
  };
  masterDataStore.addRejection(rejection);
  masterDataStore.upsertDraft({ ...draft, status: "rejected", updatedAt: rejection.rejectedAt });
  return rejection;
}

// ── Generic post helpers ───────────────────────────────────────────────────

function checkPostPreconditions(draft: MasterDataDraftRecord, approvedBy: string): void {
  requireWritesEnabled();
  if (draft.status === "rejected") throw new Error("Draft has been rejected and cannot be posted.");
  const approval = masterDataStore.getApproval(draft.draftId);
  if (!approval) throw new Error("Draft has not been approved.");
  if (approval.approvedBy !== approvedBy) throw new Error("approvedBy must match the stored approver.");
  if (approval.payloadHash !== payloadHash(draft.qboPayload)) throw new Error("Draft payload changed after approval. Re-approval is required.");
}

// ── Account posting ────────────────────────────────────────────────────────

export async function postApprovedAccount(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "account" || draft.draftType !== "create") throw new Error("Account create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await accountQbo.createAccount(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "account.created", draftId, entityType: "account", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedAccountUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "account" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Account edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await accountQbo.getAccount(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await accountQbo.updateAccount(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "account.updated", draftId, entityType: "account", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedAccountDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "account" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Account deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await accountQbo.getAccount(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await accountQbo.updateAccount(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "account.deactivated", draftId, entityType: "account", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Vendor posting ─────────────────────────────────────────────────────────

export async function postApprovedVendor(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "vendor" || draft.draftType !== "create") throw new Error("Vendor create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await vendorQbo.createVendor(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "vendor.created", draftId, entityType: "vendor", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedVendorUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "vendor" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Vendor edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await vendorQbo.getVendor(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await vendorQbo.updateVendor(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "vendor.updated", draftId, entityType: "vendor", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedVendorDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "vendor" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Vendor deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await vendorQbo.getVendor(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await vendorQbo.updateVendor(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "vendor.deactivated", draftId, entityType: "vendor", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Customer posting ───────────────────────────────────────────────────────

export async function postApprovedCustomer(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "customer" || draft.draftType !== "create") throw new Error("Customer create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await customerQbo.createCustomer(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "customer.created", draftId, entityType: "customer", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedCustomerUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "customer" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Customer edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await customerQbo.getCustomer(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await customerQbo.updateCustomer(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "customer.updated", draftId, entityType: "customer", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedCustomerDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "customer" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Customer deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await customerQbo.getCustomer(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await customerQbo.updateCustomer(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "customer.deactivated", draftId, entityType: "customer", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Class ──────────────────────────────────────────────────────────────────

export async function createClassDraft(input: ClassDraftInput): Promise<unknown> {
  const classes = await classQbo.listClasses();
  const duplicateName = classes.some((c) => c.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateClassDraft(input, classes, { duplicateName });
  const qboPayload = buildClassPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "class",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateClassDraft(draftId: string, patch: Partial<ClassDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as ClassDraftInput;
  const input: ClassDraftInput = { ...before, ...patch };
  const classes = await classQbo.listClasses();
  const duplicateName = classes.some((c) => c.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateClassDraft(input, classes, { duplicateName });
  const qboPayload = buildClassPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createClassEditDraft(qboClassId: string, editReason: string, patch: Partial<ClassDraftInput>): Promise<unknown> {
  const original = await classQbo.getClass(qboClassId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: ClassDraftInput = {
    name: o.Name as string,
    subClass: o.SubClass as boolean | undefined,
    parentRef: o.ParentRef as { value: string; name?: string } | undefined,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Class.",
    ...patch,
  };
  const classes = await classQbo.listClasses();
  const validation = validateClassDraft(baseInput, classes);
  const qboPayload = buildClassPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "class",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboClassId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createClassDeactivateDraft(qboClassId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await classQbo.getClass(qboClassId);
  const o = original as unknown as Record<string, unknown>;
  const input: ClassDraftInput = {
    name: o.Name as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Class ${qboClassId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the class."], errors: [] };
  const qboPayload = { Id: qboClassId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "class",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboClassId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function postApprovedClass(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "class" || draft.draftType !== "create") throw new Error("Class create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await classQbo.createClass(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "class.created", draftId, entityType: "class", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedClassUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "class" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Class edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await classQbo.getClass(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await classQbo.updateClass(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "class.updated", draftId, entityType: "class", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedClassDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "class" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Class deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await classQbo.getClass(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await classQbo.updateClass(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "class.deactivated", draftId, entityType: "class", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Department ─────────────────────────────────────────────────────────────

export async function createDepartmentDraft(input: DepartmentDraftInput): Promise<unknown> {
  const departments = await departmentQbo.listDepartments();
  const duplicateName = departments.some((d) => d.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateDepartmentDraft(input, departments, { duplicateName });
  const qboPayload = buildDepartmentPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "department",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateDepartmentDraft(draftId: string, patch: Partial<DepartmentDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as DepartmentDraftInput;
  const input: DepartmentDraftInput = { ...before, ...patch };
  const departments = await departmentQbo.listDepartments();
  const duplicateName = departments.some((d) => d.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateDepartmentDraft(input, departments, { duplicateName });
  const qboPayload = buildDepartmentPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createDepartmentEditDraft(qboDepartmentId: string, editReason: string, patch: Partial<DepartmentDraftInput>): Promise<unknown> {
  const original = await departmentQbo.getDepartment(qboDepartmentId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: DepartmentDraftInput = {
    name: o.Name as string,
    subDepartment: o.SubDepartment as boolean | undefined,
    parentRef: o.ParentRef as { value: string; name?: string } | undefined,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Department.",
    ...patch,
  };
  const departments = await departmentQbo.listDepartments();
  const validation = validateDepartmentDraft(baseInput, departments);
  const qboPayload = buildDepartmentPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "department",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboDepartmentId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createDepartmentDeactivateDraft(qboDepartmentId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await departmentQbo.getDepartment(qboDepartmentId);
  const o = original as unknown as Record<string, unknown>;
  const input: DepartmentDraftInput = {
    name: o.Name as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Department ${qboDepartmentId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the department."], errors: [] };
  const qboPayload = { Id: qboDepartmentId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "department",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboDepartmentId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function postApprovedDepartment(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "department" || draft.draftType !== "create") throw new Error("Department create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await departmentQbo.createDepartment(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "department.created", draftId, entityType: "department", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedDepartmentUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "department" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Department edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await departmentQbo.getDepartment(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await departmentQbo.updateDepartment(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "department.updated", draftId, entityType: "department", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedDepartmentDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "department" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Department deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await departmentQbo.getDepartment(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await departmentQbo.updateDepartment(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "department.deactivated", draftId, entityType: "department", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Term ───────────────────────────────────────────────────────────────────

export async function createTermDraft(input: TermDraftInput): Promise<unknown> {
  const terms = await termQbo.listTerms();
  const duplicateName = terms.some((t) => t.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateTermDraft(input, { duplicateName });
  const qboPayload = buildTermPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "term",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updateTermDraft(draftId: string, patch: Partial<TermDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as TermDraftInput;
  const input: TermDraftInput = { ...before, ...patch };
  const terms = await termQbo.listTerms();
  const duplicateName = terms.some((t) => t.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validateTermDraft(input, { duplicateName });
  const qboPayload = buildTermPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createTermEditDraft(qboTermId: string, editReason: string, patch: Partial<TermDraftInput>): Promise<unknown> {
  const original = await termQbo.getTerm(qboTermId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: TermDraftInput = {
    name: o.Name as string,
    termType: o.Type as string | undefined,
    dueDays: o.DueDays as number | undefined,
    discountDays: o.DiscountDays as number | undefined,
    discountPercent: o.DiscountPercent as number | undefined,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO Term.",
    ...patch,
  };
  const validation = validateTermDraft(baseInput);
  const qboPayload = buildTermPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "term",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboTermId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createTermDeactivateDraft(qboTermId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await termQbo.getTerm(qboTermId);
  const o = original as unknown as Record<string, unknown>;
  const input: TermDraftInput = {
    name: o.Name as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO Term ${qboTermId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the term."], errors: [] };
  const qboPayload = { Id: qboTermId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "term",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboTermId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function postApprovedTerm(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "term" || draft.draftType !== "create") throw new Error("Term create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await termQbo.createTerm(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "term.created", draftId, entityType: "term", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedTermUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "term" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("Term edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await termQbo.getTerm(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await termQbo.updateTerm(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "term.updated", draftId, entityType: "term", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedTermDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "term" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("Term deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await termQbo.getTerm(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await termQbo.updateTerm(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "term.deactivated", draftId, entityType: "term", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Payment method ─────────────────────────────────────────────────────────

export async function createPaymentMethodDraft(input: PaymentMethodDraftInput): Promise<unknown> {
  const methods = await paymentMethodQbo.listPaymentMethods();
  const duplicateName = methods.some((m) => m.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validatePaymentMethodDraft(input, { duplicateName });
  const qboPayload = buildPaymentMethodPayload(input);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "payment_method",
    draftType: "create",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function updatePaymentMethodDraft(draftId: string, patch: Partial<PaymentMethodDraftInput>): Promise<unknown> {
  const draft = masterDataStore.getDraft(draftId);
  if (!draft) throw new Error("Draft not found.");
  if (draft.status === "posted") throw new Error("Posted drafts cannot be edited.");
  const before = draft.input as PaymentMethodDraftInput;
  const input: PaymentMethodDraftInput = { ...before, ...patch };
  const methods = await paymentMethodQbo.listPaymentMethods();
  const duplicateName = methods.some((m) => m.Name?.toLowerCase() === input.name.trim().toLowerCase());
  const validation = validatePaymentMethodDraft(input, { duplicateName });
  const qboPayload = buildPaymentMethodPayload(input);
  const updated: MasterDataDraftRecord = { ...draft, input, validation, qboPayload, version: draft.version + 1, status: "draft", updatedAt: now() };
  masterDataStore.upsertDraft(updated, { draftId, version: updated.version, at: updated.updatedAt, diff: { before, after: input } });
  return { draftId, version: updated.version, validation, qboPayload };
}

export async function createPaymentMethodEditDraft(qboMethodId: string, editReason: string, patch: Partial<PaymentMethodDraftInput>): Promise<unknown> {
  const original = await paymentMethodQbo.getPaymentMethod(qboMethodId);
  const o = original as unknown as Record<string, unknown>;
  const baseInput: PaymentMethodDraftInput = {
    name: o.Name as string,
    type: o.Type as string | undefined,
    createdBy: "system",
    aiSummary: "Edit draft created from existing QBO PaymentMethod.",
    ...patch,
  };
  const validation = validatePaymentMethodDraft(baseInput);
  const qboPayload = buildPaymentMethodPayload(baseInput);
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "payment_method",
    draftType: "edit",
    version: 1,
    status: "draft",
    input: baseInput,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboMethodId,
    originalSnapshot: original,
    editReason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: baseInput } });
  return { draftId: draft.draftId, validation, qboPayload, originalSnapshot: original };
}

export async function createPaymentMethodDeactivateDraft(qboMethodId: string, reason: string, requestedBy: string): Promise<unknown> {
  const original = await paymentMethodQbo.getPaymentMethod(qboMethodId);
  const o = original as unknown as Record<string, unknown>;
  const input: PaymentMethodDraftInput = {
    name: o.Name as string,
    createdBy: requestedBy,
    aiSummary: `Deactivation of QBO PaymentMethod ${qboMethodId}: ${reason}`,
  };
  const validation = { status: "valid" as const, warnings: ["This will set Active=false on the payment method."], errors: [] };
  const qboPayload = { Id: qboMethodId, Active: false };
  const timestamp = now();
  const draft: MasterDataDraftRecord = {
    draftId: `md_${crypto.randomUUID()}`,
    entityType: "payment_method",
    draftType: "deactivate",
    version: 1,
    status: "draft",
    input,
    validation,
    qboPayload,
    createdAt: timestamp,
    updatedAt: timestamp,
    originalQboId: qboMethodId,
    originalSnapshot: original,
    editReason: reason,
  };
  masterDataStore.upsertDraft(draft, { draftId: draft.draftId, version: 1, at: timestamp, diff: { before: null, after: input } });
  return { draftId: draft.draftId, validation, qboPayload };
}

export async function postApprovedPaymentMethod(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM CREATE") throw new Error('confirm must be exactly "CONFIRM CREATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "payment_method" || draft.draftType !== "create") throw new Error("PaymentMethod create draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const response = await paymentMethodQbo.createPaymentMethod(draft.qboPayload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "payment_method.created", draftId, entityType: "payment_method", qboId: (response as { Id?: string }).Id, syncToken: (response as { SyncToken?: string }).SyncToken, requestPayload: draft.qboPayload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedPaymentMethodUpdate(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM UPDATE") throw new Error('confirm must be exactly "CONFIRM UPDATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "payment_method" || draft.draftType !== "edit" || !draft.originalQboId) throw new Error("PaymentMethod edit draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await paymentMethodQbo.getPaymentMethod(draft.originalQboId);
  const payload = { ...draft.qboPayload, Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, sparse: true };
  const response = await paymentMethodQbo.updatePaymentMethod(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "payment_method.updated", draftId, entityType: "payment_method", qboId: (response as { Id?: string }).Id, beforeSnapshot: latest as unknown as Record<string, unknown>, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

export async function postApprovedPaymentMethodDeactivation(draftId: string, approvedBy: string, confirm: string): Promise<unknown> {
  if (confirm !== "CONFIRM DEACTIVATE") throw new Error('confirm must be exactly "CONFIRM DEACTIVATE".');
  const draft = masterDataStore.getDraft(draftId);
  if (!draft || draft.entityType !== "payment_method" || draft.draftType !== "deactivate" || !draft.originalQboId) throw new Error("PaymentMethod deactivation draft not found.");
  checkPostPreconditions(draft, approvedBy);
  const latest = await paymentMethodQbo.getPaymentMethod(draft.originalQboId);
  const payload = { Id: (latest as { Id: string }).Id, SyncToken: (latest as { SyncToken: string }).SyncToken, Active: false, sparse: true };
  const response = await paymentMethodQbo.updatePaymentMethod(payload);
  const timestamp = now();
  masterDataStore.addPosting({ type: "payment_method.deactivated", draftId, entityType: "payment_method", qboId: (response as { Id?: string }).Id, requestPayload: payload, responsePayload: response as unknown as Record<string, unknown>, timestamp });
  masterDataStore.upsertDraft({ ...draft, status: "posted", updatedAt: timestamp });
  return response;
}

// ── Convenience: approve-and-post ─────────────────────────────────────────

export async function approveAndPostMasterDataDraft(
  entityType: MasterDataEntityType,
  draftId: string,
  approvedBy: string,
  confirm: string,
  approvalNote?: string,
): Promise<unknown> {
  const approval = approveMasterDataDraft(draftId, approvedBy, approvalNote);
  const draft = masterDataStore.getDraft(draftId)!;

  if (process.env.SAFE_MODE === "true" || process.env.ENABLE_QBO_WRITES !== "true") {
    return { approved: true, approval, posted: false, reason: "blocked_by_config", message: "Draft approved. Posting blocked by SAFE_MODE or ENABLE_QBO_WRITES." };
  }

  const postFn = resolvePostFn(entityType, draft.draftType);
  const response = await postFn(draftId, approvedBy, confirm);
  return { approved: true, approval, posted: true, response };
}

function resolvePostFn(entityType: MasterDataEntityType, draftType: MasterDataDraftRecord["draftType"]): (draftId: string, approvedBy: string, confirm: string) => Promise<unknown> {
  if (entityType === "account") {
    if (draftType === "create") return postApprovedAccount;
    if (draftType === "edit") return postApprovedAccountUpdate;
    return postApprovedAccountDeactivation;
  }
  if (entityType === "vendor") {
    if (draftType === "create") return postApprovedVendor;
    if (draftType === "edit") return postApprovedVendorUpdate;
    return postApprovedVendorDeactivation;
  }
  if (entityType === "customer") {
    if (draftType === "create") return postApprovedCustomer;
    if (draftType === "edit") return postApprovedCustomerUpdate;
    return postApprovedCustomerDeactivation;
  }
  if (entityType === "class") {
    if (draftType === "create") return postApprovedClass;
    if (draftType === "edit") return postApprovedClassUpdate;
    return postApprovedClassDeactivation;
  }
  if (entityType === "department") {
    if (draftType === "create") return postApprovedDepartment;
    if (draftType === "edit") return postApprovedDepartmentUpdate;
    return postApprovedDepartmentDeactivation;
  }
  if (entityType === "term") {
    if (draftType === "create") return postApprovedTerm;
    if (draftType === "edit") return postApprovedTermUpdate;
    return postApprovedTermDeactivation;
  }
  if (entityType === "payment_method") {
    if (draftType === "create") return postApprovedPaymentMethod;
    if (draftType === "edit") return postApprovedPaymentMethodUpdate;
    return postApprovedPaymentMethodDeactivation;
  }
  throw new Error(`No post function for entityType=${entityType} draftType=${draftType}.`);
}
