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

export interface AccountSummary {
  Id: string;
  Name?: string;
  FullyQualifiedName?: string;
  AccountType?: string;
  AccountSubType?: string;
  Active?: boolean;
  SyncToken?: string;
}

export async function listAccounts(): Promise<AccountSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Account?: AccountSummary[] } }>("findAccounts", { fetchAll: true });
    return (res?.QueryResponse?.Account ?? []).map(({ Id, Name, FullyQualifiedName, AccountType, AccountSubType, Active, SyncToken }) => ({
      Id, Name, FullyQualifiedName, AccountType, AccountSubType, Active, SyncToken,
    }));
  });
}

export async function searchAccounts(criteria: Record<string, unknown>): Promise<AccountSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Account?: AccountSummary[] } }>("findAccounts", criteria);
    return res?.QueryResponse?.Account ?? [];
  });
}

export async function getAccount(id: string): Promise<AccountSummary> {
  return withQbo(() => qboCall<AccountSummary>("getAccount", id));
}

export async function createAccount(payload: Record<string, unknown>): Promise<AccountSummary> {
  return withQbo(() => qboCall<AccountSummary>("createAccount", payload));
}

export async function updateAccount(payload: Record<string, unknown>): Promise<AccountSummary> {
  return withQbo(() => qboCall<AccountSummary>("updateAccount", payload));
}
