import { z } from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ToolDefinition } from "../types/tool-definition.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyToolDefinition = ToolDefinition<z.ZodType<any, any>>;
import * as accountQbo from "../master-data/account-qbo.js";
import * as classQbo from "../master-data/class-qbo.js";
import * as customerQbo from "../master-data/customer-qbo.js";
import * as departmentQbo from "../master-data/department-qbo.js";
import * as paymentMethodQbo from "../master-data/payment-method-qbo.js";
import * as termQbo from "../master-data/term-qbo.js";
import * as vendorQbo from "../master-data/vendor-qbo.js";
import * as service from "../master-data/service.js";

type WrappedArgs<T extends z.ZodTypeAny> = z.objectOutputType<{ params: T }, z.ZodTypeAny>;

function text(result: unknown): CallToolResult {
  return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
}
function err(e: unknown): CallToolResult {
  return { content: [{ type: "text" as const, text: `Error: ${e instanceof Error ? e.message : String(e)}` }], isError: true };
}

function tool<T extends z.ZodTypeAny>(
  name: string,
  description: string,
  schema: T,
  run: (params: z.infer<T>) => Promise<unknown> | unknown,
): ToolDefinition<T> {
  const handler = (async (args: WrappedArgs<T>): Promise<CallToolResult> => {
    try { return text(await run(args.params)); }
    catch (e) { return err(e); }
  }) as unknown as ToolDefinition<T>["handler"];
  return { name, description, schema, handler };
}

// ── Shared input fragments ─────────────────────────────────────────────────

const addrSchema = z.object({
  line1: z.string().optional(),
  city: z.string().optional(),
  countrySubDivisionCode: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
}).optional();

const refSchema = z.object({ value: z.string(), name: z.string().optional() }).optional();

const metaSchema = z.object({
  createdBy: z.string().describe("Name or identifier of the person requesting this change."),
  aiSummary: z.string().describe("One-sentence AI summary of what this draft is creating or changing."),
});

// ── Phase B: Read-only reference tools ────────────────────────────────────

export const SearchAccountsTool = tool(
  "search_accounts",
  "Read-only. Search QuickBooks Online accounts by name, type, subtype, or active status.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => accountQbo.searchAccounts(criteria),
);

export const GetAccountTool = tool(
  "get_account",
  "Read-only. Fetch a single QuickBooks Online account by Id.",
  z.object({ accountId: z.string() }),
  ({ accountId }) => accountQbo.getAccount(accountId),
);

export const SearchVendorsTool = tool(
  "search_vendors",
  "Read-only. Search QuickBooks Online vendors by DisplayName, active status, or other criteria.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => vendorQbo.searchVendors(criteria),
);

export const GetVendorTool = tool(
  "get_vendor",
  "Read-only. Fetch a single QuickBooks Online vendor by Id.",
  z.object({ vendorId: z.string() }),
  ({ vendorId }) => vendorQbo.getVendor(vendorId),
);

export const SearchCustomersTool = tool(
  "search_customers",
  "Read-only. Search QuickBooks Online customers by DisplayName, active status, or other criteria.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => customerQbo.searchCustomers(criteria),
);

export const GetCustomerTool = tool(
  "get_customer",
  "Read-only. Fetch a single QuickBooks Online customer by Id.",
  z.object({ customerId: z.string() }),
  ({ customerId }) => customerQbo.getCustomer(customerId),
);

// ── Shared draft tools ─────────────────────────────────────────────────────

export const GetMasterDataDraftTool = tool(
  "get_master_data_draft",
  "Read-only. Returns a master-data draft (account/vendor/customer) with its validation result, approval status, and QBO payload.",
  z.object({ draftId: z.string() }),
  ({ draftId }) => service.getMasterDataDraft(draftId),
);

export const ApproveMasterDataDraftTool = tool(
  "approve_master_data_draft",
  "Approval-only. Approves a valid master-data draft. Does NOT write to QuickBooks Online. Reply 'approve' and Claude will call this tool. Provide approvedBy and an optional note.",
  z.object({
    draftId: z.string(),
    approvedBy: z.string().describe("Name of the person approving."),
    approvalNote: z.string().optional().describe("Optional note — e.g. the verbatim approval phrase the user typed."),
  }),
  ({ draftId, approvedBy, approvalNote }) => service.approveMasterDataDraft(draftId, approvedBy, approvalNote),
);

export const RejectMasterDataDraftTool = tool(
  "reject_master_data_draft",
  "Rejection-only. Rejects a master-data draft and records the reason. Does NOT write to QuickBooks Online. Reply 'reject' or 'reject because ...' and Claude will call this tool.",
  z.object({
    draftId: z.string(),
    rejectedBy: z.string().describe("Name of the person rejecting."),
    rejectionReason: z.string().optional().describe("Optional reason for rejection."),
  }),
  ({ draftId, rejectedBy, rejectionReason }) => service.rejectMasterDataDraft(draftId, rejectedBy, rejectionReason),
);

// ── Phase C: Chart of accounts workflow ───────────────────────────────────

const accountInputSchema = z.object({
  name: z.string().describe("Account name as it will appear in QBO."),
  accountType: z.string().describe('QBO AccountType, e.g. "Expense", "Income", "Bank", "Other Current Asset".'),
  accountSubType: z.string().optional(),
  description: z.string().optional(),
  parentRef: refSchema,
  currencyRef: z.string().optional().describe("ISO currency code if multicurrency is enabled."),
}).merge(metaSchema);

export const CreateAccountDraftTool = tool(
  "create_account_draft",
  "Draft-only. Creates a local draft for a new QBO account. Does NOT post to QuickBooks Online. After reviewing, call approve_master_data_draft then post_approved_account.",
  accountInputSchema,
  (params) => service.createAccountDraft(params),
);

export const UpdateAccountDraftTool = tool(
  "update_account_draft",
  "Draft-only. Updates an unposted account draft, increments version, and re-runs validation. Does NOT post to QuickBooks Online.",
  z.object({ draftId: z.string(), patch: accountInputSchema.partial() }),
  ({ draftId, patch }) => service.updateAccountDraft(draftId, patch),
);

export const CreateAccountEditDraftTool = tool(
  "create_account_edit_draft",
  "Draft-only. Fetches an existing QBO account and creates a local edit draft. Does NOT update QuickBooks Online.",
  z.object({
    qboAccountId: z.string(),
    editReason: z.string(),
    requestedChanges: accountInputSchema.partial().default({}),
  }),
  ({ qboAccountId, editReason, requestedChanges }) => service.createAccountEditDraft(qboAccountId, editReason, requestedChanges),
);

export const DeactivateAccountDraftTool = tool(
  "deactivate_account_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO account (sets Active=false). Does NOT post to QuickBooks Online.",
  z.object({
    qboAccountId: z.string(),
    reason: z.string(),
    requestedBy: z.string(),
  }),
  ({ qboAccountId, reason, requestedBy }) => service.createAccountDeactivateDraft(qboAccountId, reason, requestedBy),
);

export const PostApprovedAccountTool = tool(
  "post_approved_account",
  'Writes to QBO. Creates a new account in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM CREATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedAccount(draftId, approvedBy, confirm),
);

export const PostApprovedAccountUpdateTool = tool(
  "post_approved_account_update",
  'Writes to QBO. Updates an existing QBO account from an approved edit draft. Requires confirm="CONFIRM UPDATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM UPDATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedAccountUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedAccountDeactivationTool = tool(
  "post_approved_account_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO account from an approved deactivation draft. Requires confirm="CONFIRM DEACTIVATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM DEACTIVATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedAccountDeactivation(draftId, approvedBy, confirm),
);

// ── Phase D: Vendor workflow ───────────────────────────────────────────────

const vendorInputSchema = z.object({
  displayName: z.string().describe("Vendor display name as it will appear in QBO."),
  companyName: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  currencyRef: z.string().optional(),
  billAddr: addrSchema,
  notes: z.string().optional(),
}).merge(metaSchema);

export const CreateVendorDraftTool = tool(
  "create_vendor_draft",
  "Draft-only. Creates a local draft for a new QBO vendor. Does NOT post to QuickBooks Online. After reviewing, call approve_master_data_draft then post_approved_vendor.",
  vendorInputSchema,
  (params) => service.createVendorDraft(params),
);

export const UpdateVendorDraftTool = tool(
  "update_vendor_draft",
  "Draft-only. Updates an unposted vendor draft, increments version, and re-runs validation. Does NOT post to QuickBooks Online.",
  z.object({ draftId: z.string(), patch: vendorInputSchema.partial() }),
  ({ draftId, patch }) => service.updateVendorDraft(draftId, patch),
);

export const CreateVendorEditDraftTool = tool(
  "create_vendor_edit_draft",
  "Draft-only. Fetches an existing QBO vendor and creates a local edit draft. Does NOT update QuickBooks Online.",
  z.object({
    qboVendorId: z.string(),
    editReason: z.string(),
    requestedChanges: vendorInputSchema.partial().default({}),
  }),
  ({ qboVendorId, editReason, requestedChanges }) => service.createVendorEditDraft(qboVendorId, editReason, requestedChanges),
);

export const DeactivateVendorDraftTool = tool(
  "deactivate_vendor_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO vendor (sets Active=false). Does NOT post to QuickBooks Online.",
  z.object({
    qboVendorId: z.string(),
    reason: z.string(),
    requestedBy: z.string(),
  }),
  ({ qboVendorId, reason, requestedBy }) => service.createVendorDeactivateDraft(qboVendorId, reason, requestedBy),
);

export const PostApprovedVendorTool = tool(
  "post_approved_vendor",
  'Writes to QBO. Creates a new vendor in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM CREATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedVendor(draftId, approvedBy, confirm),
);

export const PostApprovedVendorUpdateTool = tool(
  "post_approved_vendor_update",
  'Writes to QBO. Updates an existing QBO vendor from an approved edit draft. Requires confirm="CONFIRM UPDATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM UPDATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedVendorUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedVendorDeactivationTool = tool(
  "post_approved_vendor_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO vendor from an approved deactivation draft. Requires confirm="CONFIRM DEACTIVATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM DEACTIVATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedVendorDeactivation(draftId, approvedBy, confirm),
);

// ── Phase E: Customer workflow ─────────────────────────────────────────────

const customerInputSchema = z.object({
  displayName: z.string().describe("Customer display name as it will appear in QBO."),
  companyName: z.string().optional(),
  email: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  currencyRef: z.string().optional(),
  billAddr: addrSchema,
  parentRef: refSchema,
  notes: z.string().optional(),
}).merge(metaSchema);

export const CreateCustomerDraftTool = tool(
  "create_customer_draft",
  "Draft-only. Creates a local draft for a new QBO customer. Does NOT post to QuickBooks Online. After reviewing, call approve_master_data_draft then post_approved_customer.",
  customerInputSchema,
  (params) => service.createCustomerDraft(params),
);

export const UpdateCustomerDraftTool = tool(
  "update_customer_draft",
  "Draft-only. Updates an unposted customer draft, increments version, and re-runs validation. Does NOT post to QuickBooks Online.",
  z.object({ draftId: z.string(), patch: customerInputSchema.partial() }),
  ({ draftId, patch }) => service.updateCustomerDraft(draftId, patch),
);

export const CreateCustomerEditDraftTool = tool(
  "create_customer_edit_draft",
  "Draft-only. Fetches an existing QBO customer and creates a local edit draft. Does NOT update QuickBooks Online.",
  z.object({
    qboCustomerId: z.string(),
    editReason: z.string(),
    requestedChanges: customerInputSchema.partial().default({}),
  }),
  ({ qboCustomerId, editReason, requestedChanges }) => service.createCustomerEditDraft(qboCustomerId, editReason, requestedChanges),
);

export const DeactivateCustomerDraftTool = tool(
  "deactivate_customer_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO customer (sets Active=false). Does NOT post to QuickBooks Online.",
  z.object({
    qboCustomerId: z.string(),
    reason: z.string(),
    requestedBy: z.string(),
  }),
  ({ qboCustomerId, reason, requestedBy }) => service.createCustomerDeactivateDraft(qboCustomerId, reason, requestedBy),
);

export const PostApprovedCustomerTool = tool(
  "post_approved_customer",
  'Writes to QBO. Creates a new customer in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM CREATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedCustomer(draftId, approvedBy, confirm),
);

export const PostApprovedCustomerUpdateTool = tool(
  "post_approved_customer_update",
  'Writes to QBO. Updates an existing QBO customer from an approved edit draft. Requires confirm="CONFIRM UPDATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM UPDATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedCustomerUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedCustomerDeactivationTool = tool(
  "post_approved_customer_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO customer from an approved deactivation draft. Requires confirm="CONFIRM DEACTIVATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.literal("CONFIRM DEACTIVATE"),
  }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedCustomerDeactivation(draftId, approvedBy, confirm),
);

// ── Phase F: Class workflow ────────────────────────────────────────────────

const classInputSchema = z.object({
  name: z.string().describe("Class name as it will appear in QBO."),
  subClass: z.boolean().optional().describe("If true, this is a sub-class of parentRef."),
  parentRef: refSchema,
}).merge(metaSchema);

export const SearchClassesTool = tool(
  "search_classes",
  "Read-only. Search QuickBooks Online classes by name or active status.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => classQbo.searchClasses(criteria),
);

export const GetClassTool = tool(
  "get_class",
  "Read-only. Fetch a single QuickBooks Online class by Id.",
  z.object({ classId: z.string() }),
  ({ classId }) => classQbo.getClass(classId),
);

export const CreateClassDraftTool = tool(
  "create_class_draft",
  "Draft-only. Creates a local draft for a new QBO class. Does NOT post to QuickBooks Online.",
  classInputSchema,
  (params) => service.createClassDraft(params),
);

export const UpdateClassDraftTool = tool(
  "update_class_draft",
  "Draft-only. Updates an unposted class draft, increments version, and re-runs validation.",
  z.object({ draftId: z.string(), patch: classInputSchema.partial() }),
  ({ draftId, patch }) => service.updateClassDraft(draftId, patch),
);

export const CreateClassEditDraftTool = tool(
  "create_class_edit_draft",
  "Draft-only. Fetches an existing QBO class and creates a local edit draft.",
  z.object({ qboClassId: z.string(), editReason: z.string(), requestedChanges: classInputSchema.partial().default({}) }),
  ({ qboClassId, editReason, requestedChanges }) => service.createClassEditDraft(qboClassId, editReason, requestedChanges),
);

export const DeactivateClassDraftTool = tool(
  "deactivate_class_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO class (sets Active=false).",
  z.object({ qboClassId: z.string(), reason: z.string(), requestedBy: z.string() }),
  ({ qboClassId, reason, requestedBy }) => service.createClassDeactivateDraft(qboClassId, reason, requestedBy),
);

export const PostApprovedClassTool = tool(
  "post_approved_class",
  'Writes to QBO. Creates a new class in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM CREATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedClass(draftId, approvedBy, confirm),
);

export const PostApprovedClassUpdateTool = tool(
  "post_approved_class_update",
  'Writes to QBO. Updates an existing QBO class from an approved edit draft. Requires confirm="CONFIRM UPDATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM UPDATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedClassUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedClassDeactivationTool = tool(
  "post_approved_class_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO class. Requires confirm="CONFIRM DEACTIVATE", ENABLE_QBO_WRITES=true, SAFE_MODE=false.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM DEACTIVATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedClassDeactivation(draftId, approvedBy, confirm),
);

export const ApproveAndPostClassTool = tool(
  "approve_and_post_class",
  'Convenience: approves and immediately posts a class draft if writes are enabled.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.string(), approvalNote: z.string().optional() }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("class", draftId, approvedBy, confirm, approvalNote),
);

// ── Phase F: Department workflow ───────────────────────────────────────────

const departmentInputSchema = z.object({
  name: z.string().describe("Department name as it will appear in QBO."),
  subDepartment: z.boolean().optional().describe("If true, this is a sub-department of parentRef."),
  parentRef: refSchema,
}).merge(metaSchema);

export const SearchDepartmentsTool = tool(
  "search_departments",
  "Read-only. Search QuickBooks Online departments/locations by name or active status.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => departmentQbo.searchDepartments(criteria),
);

export const GetDepartmentTool = tool(
  "get_department",
  "Read-only. Fetch a single QuickBooks Online department by Id.",
  z.object({ departmentId: z.string() }),
  ({ departmentId }) => departmentQbo.getDepartment(departmentId),
);

export const CreateDepartmentDraftTool = tool(
  "create_department_draft",
  "Draft-only. Creates a local draft for a new QBO department. Does NOT post to QuickBooks Online.",
  departmentInputSchema,
  (params) => service.createDepartmentDraft(params),
);

export const UpdateDepartmentDraftTool = tool(
  "update_department_draft",
  "Draft-only. Updates an unposted department draft, increments version, and re-runs validation.",
  z.object({ draftId: z.string(), patch: departmentInputSchema.partial() }),
  ({ draftId, patch }) => service.updateDepartmentDraft(draftId, patch),
);

export const CreateDepartmentEditDraftTool = tool(
  "create_department_edit_draft",
  "Draft-only. Fetches an existing QBO department and creates a local edit draft.",
  z.object({ qboDepartmentId: z.string(), editReason: z.string(), requestedChanges: departmentInputSchema.partial().default({}) }),
  ({ qboDepartmentId, editReason, requestedChanges }) => service.createDepartmentEditDraft(qboDepartmentId, editReason, requestedChanges),
);

export const DeactivateDepartmentDraftTool = tool(
  "deactivate_department_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO department (sets Active=false).",
  z.object({ qboDepartmentId: z.string(), reason: z.string(), requestedBy: z.string() }),
  ({ qboDepartmentId, reason, requestedBy }) => service.createDepartmentDeactivateDraft(qboDepartmentId, reason, requestedBy),
);

export const PostApprovedDepartmentTool = tool(
  "post_approved_department",
  'Writes to QBO. Creates a new department in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM CREATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedDepartment(draftId, approvedBy, confirm),
);

export const PostApprovedDepartmentUpdateTool = tool(
  "post_approved_department_update",
  'Writes to QBO. Updates an existing QBO department from an approved edit draft. Requires confirm="CONFIRM UPDATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM UPDATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedDepartmentUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedDepartmentDeactivationTool = tool(
  "post_approved_department_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO department. Requires confirm="CONFIRM DEACTIVATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM DEACTIVATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedDepartmentDeactivation(draftId, approvedBy, confirm),
);

export const ApproveAndPostDepartmentTool = tool(
  "approve_and_post_department",
  'Convenience: approves and immediately posts a department draft if writes are enabled.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.string(), approvalNote: z.string().optional() }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("department", draftId, approvedBy, confirm, approvalNote),
);

// ── Phase F: Terms workflow ────────────────────────────────────────────────

const termInputSchema = z.object({
  name: z.string().describe("Term name as it will appear in QBO (e.g. 'Net 30')."),
  termType: z.string().optional().describe('"STANDARD" or "DATE_DRIVEN".'),
  dueDays: z.number().int().min(0).optional().describe("Number of days until payment is due."),
  discountDays: z.number().int().min(0).optional().describe("Days within which discount applies."),
  discountPercent: z.number().min(0).max(100).optional().describe("Early payment discount percentage (0–100)."),
}).merge(metaSchema);

export const SearchTermsTool = tool(
  "search_terms",
  "Read-only. Search QuickBooks Online payment terms by name or active status.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => termQbo.searchTerms(criteria),
);

export const GetTermTool = tool(
  "get_term",
  "Read-only. Fetch a single QuickBooks Online payment term by Id.",
  z.object({ termId: z.string() }),
  ({ termId }) => termQbo.getTerm(termId),
);

export const CreateTermDraftTool = tool(
  "create_term_draft",
  "Draft-only. Creates a local draft for a new QBO payment term. Does NOT post to QuickBooks Online.",
  termInputSchema,
  (params) => service.createTermDraft(params),
);

export const UpdateTermDraftTool = tool(
  "update_term_draft",
  "Draft-only. Updates an unposted term draft, increments version, and re-runs validation.",
  z.object({ draftId: z.string(), patch: termInputSchema.partial() }),
  ({ draftId, patch }) => service.updateTermDraft(draftId, patch),
);

export const CreateTermEditDraftTool = tool(
  "create_term_edit_draft",
  "Draft-only. Fetches an existing QBO term and creates a local edit draft.",
  z.object({ qboTermId: z.string(), editReason: z.string(), requestedChanges: termInputSchema.partial().default({}) }),
  ({ qboTermId, editReason, requestedChanges }) => service.createTermEditDraft(qboTermId, editReason, requestedChanges),
);

export const DeactivateTermDraftTool = tool(
  "deactivate_term_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO term (sets Active=false). QBO supports Active:false on Terms.",
  z.object({ qboTermId: z.string(), reason: z.string(), requestedBy: z.string() }),
  ({ qboTermId, reason, requestedBy }) => service.createTermDeactivateDraft(qboTermId, reason, requestedBy),
);

export const PostApprovedTermTool = tool(
  "post_approved_term",
  'Writes to QBO. Creates a new payment term in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM CREATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedTerm(draftId, approvedBy, confirm),
);

export const PostApprovedTermUpdateTool = tool(
  "post_approved_term_update",
  'Writes to QBO. Updates an existing QBO term from an approved edit draft. Requires confirm="CONFIRM UPDATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM UPDATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedTermUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedTermDeactivationTool = tool(
  "post_approved_term_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO payment term. Requires confirm="CONFIRM DEACTIVATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM DEACTIVATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedTermDeactivation(draftId, approvedBy, confirm),
);

export const ApproveAndPostTermTool = tool(
  "approve_and_post_term",
  'Convenience: approves and immediately posts a term draft if writes are enabled.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.string(), approvalNote: z.string().optional() }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("term", draftId, approvedBy, confirm, approvalNote),
);

// ── Phase F: Payment methods workflow ─────────────────────────────────────

const paymentMethodInputSchema = z.object({
  name: z.string().describe("Payment method name as it will appear in QBO."),
  type: z.string().optional().describe('"CREDIT_CARD" or "NON_CREDIT_CARD".'),
}).merge(metaSchema);

export const SearchPaymentMethodsTool = tool(
  "search_payment_methods",
  "Read-only. Search QuickBooks Online payment methods by name or type.",
  z.object({ criteria: z.record(z.unknown()).default({}) }),
  ({ criteria }) => paymentMethodQbo.searchPaymentMethods(criteria),
);

export const GetPaymentMethodTool = tool(
  "get_payment_method",
  "Read-only. Fetch a single QuickBooks Online payment method by Id.",
  z.object({ paymentMethodId: z.string() }),
  ({ paymentMethodId }) => paymentMethodQbo.getPaymentMethod(paymentMethodId),
);

export const CreatePaymentMethodDraftTool = tool(
  "create_payment_method_draft",
  "Draft-only. Creates a local draft for a new QBO payment method. Does NOT post to QuickBooks Online.",
  paymentMethodInputSchema,
  (params) => service.createPaymentMethodDraft(params),
);

export const UpdatePaymentMethodDraftTool = tool(
  "update_payment_method_draft",
  "Draft-only. Updates an unposted payment method draft, increments version, and re-runs validation.",
  z.object({ draftId: z.string(), patch: paymentMethodInputSchema.partial() }),
  ({ draftId, patch }) => service.updatePaymentMethodDraft(draftId, patch),
);

export const CreatePaymentMethodEditDraftTool = tool(
  "create_payment_method_edit_draft",
  "Draft-only. Fetches an existing QBO payment method and creates a local edit draft.",
  z.object({ qboMethodId: z.string(), editReason: z.string(), requestedChanges: paymentMethodInputSchema.partial().default({}) }),
  ({ qboMethodId, editReason, requestedChanges }) => service.createPaymentMethodEditDraft(qboMethodId, editReason, requestedChanges),
);

export const DeactivatePaymentMethodDraftTool = tool(
  "deactivate_payment_method_draft",
  "Draft-only. Creates a deactivation draft for an existing QBO payment method (sets Active=false). QBO supports Active:false on PaymentMethod.",
  z.object({ qboMethodId: z.string(), reason: z.string(), requestedBy: z.string() }),
  ({ qboMethodId, reason, requestedBy }) => service.createPaymentMethodDeactivateDraft(qboMethodId, reason, requestedBy),
);

export const PostApprovedPaymentMethodTool = tool(
  "post_approved_payment_method",
  'Writes to QBO. Creates a new payment method in QuickBooks Online from an approved draft. Requires confirm="CONFIRM CREATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM CREATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedPaymentMethod(draftId, approvedBy, confirm),
);

export const PostApprovedPaymentMethodUpdateTool = tool(
  "post_approved_payment_method_update",
  'Writes to QBO. Updates an existing QBO payment method from an approved edit draft. Requires confirm="CONFIRM UPDATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM UPDATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedPaymentMethodUpdate(draftId, approvedBy, confirm),
);

export const PostApprovedPaymentMethodDeactivationTool = tool(
  "post_approved_payment_method_deactivation",
  'Writes to QBO. Deactivates (Active=false) an existing QBO payment method. Requires confirm="CONFIRM DEACTIVATE".',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.literal("CONFIRM DEACTIVATE") }),
  ({ draftId, approvedBy, confirm }) => service.postApprovedPaymentMethodDeactivation(draftId, approvedBy, confirm),
);

export const ApproveAndPostPaymentMethodTool = tool(
  "approve_and_post_payment_method",
  'Convenience: approves and immediately posts a payment method draft if writes are enabled.',
  z.object({ draftId: z.string(), approvedBy: z.string(), confirm: z.string(), approvalNote: z.string().optional() }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("payment_method", draftId, approvedBy, confirm, approvalNote),
);

// ── Phase I: Approve-and-post convenience tools ────────────────────────────

export const ApproveAndPostAccountTool = tool(
  "approve_and_post_account",
  'Convenience: approves and immediately posts an account draft if writes are enabled. If SAFE_MODE=true or ENABLE_QBO_WRITES=false, approval is recorded but posting returns posted:false. Requires confirm="CONFIRM CREATE"|"CONFIRM UPDATE"|"CONFIRM DEACTIVATE" matching the draft type.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.string().describe('"CONFIRM CREATE", "CONFIRM UPDATE", or "CONFIRM DEACTIVATE"'),
    approvalNote: z.string().optional(),
  }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("account", draftId, approvedBy, confirm, approvalNote),
);

export const ApproveAndPostVendorTool = tool(
  "approve_and_post_vendor",
  'Convenience: approves and immediately posts a vendor draft if writes are enabled. If SAFE_MODE=true or ENABLE_QBO_WRITES=false, approval is recorded but posting returns posted:false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.string().describe('"CONFIRM CREATE", "CONFIRM UPDATE", or "CONFIRM DEACTIVATE"'),
    approvalNote: z.string().optional(),
  }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("vendor", draftId, approvedBy, confirm, approvalNote),
);

export const ApproveAndPostCustomerTool = tool(
  "approve_and_post_customer",
  'Convenience: approves and immediately posts a customer draft if writes are enabled. If SAFE_MODE=true or ENABLE_QBO_WRITES=false, approval is recorded but posting returns posted:false.',
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    confirm: z.string().describe('"CONFIRM CREATE", "CONFIRM UPDATE", or "CONFIRM DEACTIVATE"'),
    approvalNote: z.string().optional(),
  }),
  ({ draftId, approvedBy, confirm, approvalNote }) => service.approveAndPostMasterDataDraft("customer", draftId, approvedBy, confirm, approvalNote),
);

// ── Export all ─────────────────────────────────────────────────────────────

export const ControlledMasterDataTools: AnyToolDefinition[] = [
  // Phase B — read-only
  SearchAccountsTool,
  GetAccountTool,
  SearchVendorsTool,
  GetVendorTool,
  SearchCustomersTool,
  GetCustomerTool,
  // Shared draft ops
  GetMasterDataDraftTool,
  ApproveMasterDataDraftTool,
  RejectMasterDataDraftTool,
  // Phase C — accounts
  CreateAccountDraftTool,
  UpdateAccountDraftTool,
  CreateAccountEditDraftTool,
  DeactivateAccountDraftTool,
  PostApprovedAccountTool,
  PostApprovedAccountUpdateTool,
  PostApprovedAccountDeactivationTool,
  ApproveAndPostAccountTool,
  // Phase D — vendors
  CreateVendorDraftTool,
  UpdateVendorDraftTool,
  CreateVendorEditDraftTool,
  DeactivateVendorDraftTool,
  PostApprovedVendorTool,
  PostApprovedVendorUpdateTool,
  PostApprovedVendorDeactivationTool,
  ApproveAndPostVendorTool,
  // Phase E — customers
  CreateCustomerDraftTool,
  UpdateCustomerDraftTool,
  CreateCustomerEditDraftTool,
  DeactivateCustomerDraftTool,
  PostApprovedCustomerTool,
  PostApprovedCustomerUpdateTool,
  PostApprovedCustomerDeactivationTool,
  ApproveAndPostCustomerTool,
  // Phase F — classes
  SearchClassesTool,
  GetClassTool,
  CreateClassDraftTool,
  UpdateClassDraftTool,
  CreateClassEditDraftTool,
  DeactivateClassDraftTool,
  PostApprovedClassTool,
  PostApprovedClassUpdateTool,
  PostApprovedClassDeactivationTool,
  ApproveAndPostClassTool,
  // Phase F — departments
  SearchDepartmentsTool,
  GetDepartmentTool,
  CreateDepartmentDraftTool,
  UpdateDepartmentDraftTool,
  CreateDepartmentEditDraftTool,
  DeactivateDepartmentDraftTool,
  PostApprovedDepartmentTool,
  PostApprovedDepartmentUpdateTool,
  PostApprovedDepartmentDeactivationTool,
  ApproveAndPostDepartmentTool,
  // Phase F — terms
  SearchTermsTool,
  GetTermTool,
  CreateTermDraftTool,
  UpdateTermDraftTool,
  CreateTermEditDraftTool,
  DeactivateTermDraftTool,
  PostApprovedTermTool,
  PostApprovedTermUpdateTool,
  PostApprovedTermDeactivationTool,
  ApproveAndPostTermTool,
  // Phase F — payment methods
  SearchPaymentMethodsTool,
  GetPaymentMethodTool,
  CreatePaymentMethodDraftTool,
  UpdatePaymentMethodDraftTool,
  CreatePaymentMethodEditDraftTool,
  DeactivatePaymentMethodDraftTool,
  PostApprovedPaymentMethodTool,
  PostApprovedPaymentMethodUpdateTool,
  PostApprovedPaymentMethodDeactivationTool,
  ApproveAndPostPaymentMethodTool,
];
