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

export interface CustomerSummary {
  Id: string;
  DisplayName?: string;
  FullyQualifiedName?: string;
  CompanyName?: string;
  Active?: boolean;
  SyncToken?: string;
}

export async function listCustomers(): Promise<CustomerSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Customer?: CustomerSummary[] } }>("findCustomers", { fetchAll: true });
    return (res?.QueryResponse?.Customer ?? []).map(({ Id, DisplayName, FullyQualifiedName, CompanyName, Active, SyncToken }) => ({
      Id, DisplayName, FullyQualifiedName, CompanyName, Active, SyncToken,
    }));
  });
}

export async function searchCustomers(criteria: Record<string, unknown>): Promise<CustomerSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Customer?: CustomerSummary[] } }>("findCustomers", criteria);
    return res?.QueryResponse?.Customer ?? [];
  });
}

export async function getCustomer(id: string): Promise<CustomerSummary> {
  return withQbo(() => qboCall<CustomerSummary>("getCustomer", id));
}

export async function createCustomer(payload: Record<string, unknown>): Promise<CustomerSummary> {
  return withQbo(() => qboCall<CustomerSummary>("createCustomer", payload));
}

export async function updateCustomer(payload: Record<string, unknown>): Promise<CustomerSummary> {
  return withQbo(() => qboCall<CustomerSummary>("updateCustomer", payload));
}
