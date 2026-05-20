export type MasterDataEntityType = "account" | "vendor" | "customer" | "class" | "department" | "term" | "payment_method";
export type MasterDataDraftType = "create" | "edit" | "deactivate";
export type MasterDataDraftStatus =
  | "draft"
  | "approved"
  | "rejected"
  | "posted"
  | "post_failed";

// ── Per-entity input shapes ────────────────────────────────────────────────

export interface AccountDraftInput {
  name: string;
  accountType: string;
  accountSubType?: string;
  description?: string;
  parentRef?: { value: string; name?: string };
  currencyRef?: string;
  createdBy: string;
  aiSummary: string;
}

export interface VendorDraftInput {
  displayName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  website?: string;
  currencyRef?: string;
  billAddr?: QboAddress;
  notes?: string;
  createdBy: string;
  aiSummary: string;
}

export interface CustomerDraftInput {
  displayName: string;
  companyName?: string;
  email?: string;
  phone?: string;
  website?: string;
  currencyRef?: string;
  billAddr?: QboAddress;
  parentRef?: { value: string; name?: string };
  notes?: string;
  createdBy: string;
  aiSummary: string;
}

export interface QboAddress {
  line1?: string;
  city?: string;
  countrySubDivisionCode?: string;
  postalCode?: string;
  country?: string;
}

export interface ClassDraftInput {
  name: string;
  subClass?: boolean;
  parentRef?: { value: string; name?: string };
  createdBy: string;
  aiSummary: string;
}

export interface DepartmentDraftInput {
  name: string;
  subDepartment?: boolean;
  parentRef?: { value: string; name?: string };
  createdBy: string;
  aiSummary: string;
}

export interface TermDraftInput {
  name: string;
  termType?: string;
  dueDays?: number;
  discountDays?: number;
  discountPercent?: number;
  createdBy: string;
  aiSummary: string;
}

export interface PaymentMethodDraftInput {
  name: string;
  type?: string;
  createdBy: string;
  aiSummary: string;
}

// Union of all supported input types
export type MasterDataInput =
  | AccountDraftInput
  | VendorDraftInput
  | CustomerDraftInput
  | ClassDraftInput
  | DepartmentDraftInput
  | TermDraftInput
  | PaymentMethodDraftInput;

// ── Validation ─────────────────────────────────────────────────────────────

export interface MasterDataValidationResult {
  status: "valid" | "invalid";
  warnings: string[];
  errors: string[];
}

// ── Draft record ───────────────────────────────────────────────────────────

export interface MasterDataDraftRecord {
  draftId: string;
  entityType: MasterDataEntityType;
  draftType: MasterDataDraftType;
  version: number;
  status: MasterDataDraftStatus;
  input: MasterDataInput;
  validation: MasterDataValidationResult;
  qboPayload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  originalQboId?: string;
  originalSnapshot?: unknown;
  editReason?: string;
}

// ── Approval / rejection ───────────────────────────────────────────────────

export interface MasterDataApprovalRecord {
  draftId: string;
  approvedBy: string;
  approvalNote?: string;
  approvedAt: string;
  draftVersion: number;
  payloadHash: string;
  source: string;
  approvalAction: "approved";
}

export interface MasterDataRejectionRecord {
  draftId: string;
  rejectedBy: string;
  rejectionReason?: string;
  rejectedAt: string;
  draftVersion: number;
}
