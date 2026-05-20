import { z } from "zod";
import { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ToolDefinition } from "../types/tool-definition.js";
import * as qbo from "../journal/qbo.js";
import * as service from "../journal/service.js";

type WrappedToolArgs<T extends z.ZodTypeAny> = z.objectOutputType<{ params: T }, z.ZodTypeAny>;

const refSchema = z.object({ value: z.string(), name: z.string().optional() });
const entityRefSchema = refSchema.extend({ type: z.enum(["Customer", "Vendor", "Employee"]) });
const lineSchema = z.object({
  postingType: z.enum(["Debit", "Credit"]),
  amount: z.number(),
  accountRef: refSchema,
  description: z.string().optional(),
  entityRef: entityRefSchema.optional(),
  classRef: refSchema.optional(),
  departmentRef: refSchema.optional(),
});
const draftInputSchema = z.object({
  realmId: z.string(),
  txnDate: z.string(),
  docNumber: z.string().optional(),
  privateNote: z.string().optional(),
  currencyRef: z.string().optional(),
  lines: z.array(lineSchema),
  supportRefs: z.array(z.string()).optional(),
  createdBy: z.string(),
  aiSummary: z.string(),
});

function text(result: unknown): CallToolResult {
  return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
}

function error(err: unknown): CallToolResult {
  return { content: [{ type: "text" as const, text: `Error: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
}

function tool<T extends z.ZodTypeAny>(
  name: string,
  description: string,
  schema: T,
  run: (params: z.infer<T>) => Promise<unknown> | unknown
): ToolDefinition<T> {
  const handler = (async (args: WrappedToolArgs<T>): Promise<CallToolResult> => {
    try {
      return text(await run(args.params));
    } catch (err) {
      return error(err);
    }
  }) as unknown as ToolDefinition<T>["handler"];

  return {
    name,
    description,
    schema,
    handler,
  };
}

export const ListAccountsTool = tool(
  "list_accounts",
  "Read-only. Returns the QuickBooks Online chart of accounts with Id, Name, FullyQualifiedName, AccountType, AccountSubType, and Active.",
  z.object({}),
  () => qbo.listAccounts()
);

export const ListClassesTool = tool(
  "list_classes",
  "Read-only. Returns QuickBooks Online classes when classes are enabled.",
  z.object({}),
  () => qbo.listClasses()
);

export const ListDepartmentsTool = tool(
  "list_departments",
  "Read-only. Returns QuickBooks Online departments, also known as Locations in the UI.",
  z.object({}),
  () => qbo.listDepartments()
);

export const ListVendorsTool = tool(
  "list_vendors",
  "Read-only. Returns QuickBooks Online vendors for A/P journal line entity references.",
  z.object({}),
  () => qbo.listVendors()
);

export const ListCustomersTool = tool(
  "list_customers",
  "Read-only. Returns QuickBooks Online customers for A/R journal line entity references.",
  z.object({}),
  () => qbo.listCustomers()
);

export const CreateJournalDraftTool = tool(
  "create_journal_draft",
  "Draft-only. Stores and validates a local journal draft. This tool does not post to QuickBooks Online.",
  draftInputSchema,
  (params) => service.createDraft(params)
);

export const UpdateJournalDraftTool = tool(
  "update_journal_draft",
  "Draft-only. Updates an unposted local journal draft, increments version, stores a before/after diff, and re-runs validation. This tool does not post to QuickBooks Online.",
  z.object({ draftId: z.string(), patch: draftInputSchema.partial() }),
  ({ draftId, patch }) => service.updateDraft(draftId, patch)
);

export const GetJournalDraftTool = tool(
  "get_journal_draft",
  "Read-only. Returns local journal draft, validation results, approval status, and QBO-ready payload.",
  z.object({ draftId: z.string() }),
  ({ draftId }) => service.getDraft(draftId)
);

export const ApproveJournalDraftTool = tool(
  "approve_journal_draft",
  "Approval-only. Approves a valid local journal draft and stores approver, timestamp, draft version, and payload hash. This tool does not post to QuickBooks Online.",
  z.object({ draftId: z.string(), approvedBy: z.string(), approvalNote: z.string().optional() }),
  ({ draftId, approvedBy, approvalNote }) => service.approveDraft(draftId, approvedBy, approvalNote)
);

export const PostApprovedJournalTool = tool(
  "post_approved_journal",
  "Writes to QBO. Posts an approved journal draft to QuickBooks Online only when validation passed, approval hash still matches, ENABLE_QBO_WRITES=true, SAFE_MODE=false, and approvalConfirmation is exact.",
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    approvalConfirmation: z.literal("I approve posting this journal to QuickBooks Online"),
  }),
  ({ draftId, approvedBy, approvalConfirmation }) => service.postApprovedDraft(draftId, approvedBy, approvalConfirmation)
);

export const CreateJournalEditDraftTool = tool(
  "create_journal_edit_draft",
  "Draft-only. Fetches a current QBO JournalEntry by Id and creates a local edit draft preserving the original snapshot. This tool does not update QuickBooks Online.",
  z.object({ qboJournalEntryId: z.string(), editReason: z.string(), requestedChanges: draftInputSchema.partial().default({}) }),
  ({ qboJournalEntryId, editReason, requestedChanges }) => service.createEditDraft(qboJournalEntryId, editReason, requestedChanges)
);

export const PostApprovedJournalUpdateTool = tool(
  "post_approved_journal_update",
  "Writes to QBO. Updates a QuickBooks Online JournalEntry from an approved edit draft using the latest Id and SyncToken. Requires exact approvalConfirmation and write env gates.",
  z.object({
    draftId: z.string(),
    approvedBy: z.string(),
    approvalConfirmation: z.literal("I approve posting this journal to QuickBooks Online"),
  }),
  ({ draftId, approvedBy, approvalConfirmation }) => service.postApprovedUpdate(draftId, approvedBy, approvalConfirmation)
);

export const VoidOrReverseJournalTool = tool(
  "void_or_reverse_journal",
  "Writes to QBO. Defaults to reverse by creating an offsetting journal entry. Delete is blocked unless ENABLE_QBO_JOURNAL_DELETE=true. Requires exact approvalConfirmation and write env gates.",
  z.object({
    qboJournalEntryId: z.string(),
    mode: z.enum(["reverse", "delete"]).optional().default("reverse"),
    reversalDate: z.string().optional(),
    reason: z.string(),
    approvedBy: z.string(),
    approvalConfirmation: z.literal("I approve reversing or deleting this journal in QuickBooks Online"),
  }),
  (params) => service.voidOrReverseJournal(params)
);

export const SearchJournalEntriesControlledTool = tool(
  "search_journal_entries",
  "Read-only. Searches QuickBooks Online JournalEntry records by supported QBO criteria such as date range, doc number, account, amount, or Id where possible.",
  z.object({
    criteria: z.record(z.any()).default({}),
  }),
  ({ criteria }) => qbo.searchJournalEntries(criteria)
);

export const GetJournalEntryControlledTool = tool(
  "get_journal_entry",
  "Read-only. Fetches a QuickBooks Online JournalEntry by Id.",
  z.object({ qboJournalEntryId: z.string() }),
  ({ qboJournalEntryId }) => qbo.getJournalEntry(qboJournalEntryId)
);

export const ControlledJournalWorkflowTools = [
  ListAccountsTool,
  ListClassesTool,
  ListDepartmentsTool,
  ListVendorsTool,
  ListCustomersTool,
  CreateJournalDraftTool,
  UpdateJournalDraftTool,
  GetJournalDraftTool,
  ApproveJournalDraftTool,
  PostApprovedJournalTool,
  CreateJournalEditDraftTool,
  PostApprovedJournalUpdateTool,
  VoidOrReverseJournalTool,
  SearchJournalEntriesControlledTool,
  GetJournalEntryControlledTool,
];
