import { quickbooksClient } from "../clients/quickbooks-client.js";
import { formatError } from "../helpers/format-error.js";

async function withQbo<T>(fn: () => Promise<T>): Promise<T> {
  await quickbooksClient.authenticate();
  return fn();
}

function qboCall<T>(method: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const qb = quickbooksClient.getQuickbooks() as unknown as Record<string, (...a: unknown[]) => void>;
    qb[method](...args, (err: unknown, result: T) => {
      if (err) reject(new Error(formatError(err)));
      else resolve(result);
    });
  });
}

export interface TermSummary {
  Id: string;
  Name?: string;
  Type?: string;
  DueDays?: number;
  DiscountDays?: number;
  DiscountPercent?: number;
  Active?: boolean;
  SyncToken?: string;
}

export async function listTerms(): Promise<TermSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Term?: TermSummary[] } }>("findTerms", { fetchAll: true });
    return (res?.QueryResponse?.Term ?? []).map(({ Id, Name, Type, DueDays, DiscountDays, DiscountPercent, Active, SyncToken }) => ({
      Id, Name, Type, DueDays, DiscountDays, DiscountPercent, Active, SyncToken,
    }));
  });
}

export async function searchTerms(criteria: Record<string, unknown>): Promise<TermSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Term?: TermSummary[] } }>("findTerms", criteria);
    return res?.QueryResponse?.Term ?? [];
  });
}

export async function getTerm(id: string): Promise<TermSummary> {
  return withQbo(() => qboCall<TermSummary>("getTerm", id));
}

export async function createTerm(payload: Record<string, unknown>): Promise<TermSummary> {
  return withQbo(() => qboCall<TermSummary>("createTerm", payload));
}

export async function updateTerm(payload: Record<string, unknown>): Promise<TermSummary> {
  return withQbo(() => qboCall<TermSummary>("updateTerm", payload));
}
