export type PostingType = "Debit" | "Credit";
export type EntityType = "Customer" | "Vendor" | "Employee";

export interface QboRef {
  value: string;
  name?: string;
}

export interface JournalEntityRef extends QboRef {
  type: EntityType;
}

export interface JournalDraftLine {
  postingType: PostingType;
  amount: number;
  accountRef: QboRef;
  description?: string;
  entityRef?: JournalEntityRef;
  classRef?: QboRef;
  departmentRef?: QboRef;
}

export interface JournalDraftInput {
  realmId: string;
  txnDate: string;
  docNumber?: string;
  privateNote?: string;
  currencyRef?: string;
  lines: JournalDraftLine[];
  supportRefs?: string[];
  createdBy: string;
  aiSummary: string;
}

export interface AccountSummary {
  Id: string;
  Name?: string;
  FullyQualifiedName?: string;
  AccountType?: string;
  AccountSubType?: string;
  Active?: boolean;
}

export interface JournalValidationResult {
  status: "valid" | "invalid";
  warnings: string[];
  errors: string[];
}

export interface JournalDraftRecord {
  draftId: string;
  type: "create" | "edit";
  version: number;
  status: "draft" | "approved" | "posted" | "voided";
  input: JournalDraftInput;
  validation: JournalValidationResult;
  qboPayload: any;
  createdAt: string;
  updatedAt: string;
  originalQboJournalEntryId?: string;
  originalSnapshot?: any;
  editReason?: string;
}

export interface JournalApprovalRecord {
  draftId: string;
  approvedBy: string;
  approvalNote?: string;
  approvedAt: string;
  draftVersion: number;
  payloadHash: string;
}
