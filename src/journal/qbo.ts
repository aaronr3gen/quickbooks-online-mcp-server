import { quickbooksClient } from "../clients/quickbooks-client.js";
import { formatError } from "../helpers/format-error.js";
import { AccountSummary } from "./types.js";

async function qboCall<T>(method: string, ...args: any[]): Promise<T> {
  return withRetry(() => new Promise<T>((resolve, reject) => {
    const quickbooks = quickbooksClient.getQuickbooks() as any;
    quickbooks[method](...args, (err: any, response: T) => {
      if (err) reject(new Error(formatError(err)));
      else resolve(response);
    });
  }));
}

async function withQbo<T>(fn: () => Promise<T>): Promise<T> {
  await quickbooksClient.authenticate();
  return fn();
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) break;
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
  throw lastError;
}

function queryResponseRows(response: any, key: string): any[] {
  return response?.QueryResponse?.[key] || [];
}

export async function listAccounts(): Promise<AccountSummary[]> {
  return withQbo(async () => {
    const response: any = await qboCall("findAccounts", { fetchAll: true });
    return queryResponseRows(response, "Account").map((account) => ({
      Id: account.Id,
      Name: account.Name,
      FullyQualifiedName: account.FullyQualifiedName,
      AccountType: account.AccountType,
      AccountSubType: account.AccountSubType,
      Active: account.Active,
    }));
  });
}

export async function listClasses(): Promise<any[]> {
  return withQbo(async () => queryResponseRows(await qboCall("findClasses", { fetchAll: true }), "Class")
    .map(({ Id, Name, Active }: any) => ({ Id, Name, Active })));
}

export async function listDepartments(): Promise<any[]> {
  return withQbo(async () => queryResponseRows(await qboCall("findDepartments", { fetchAll: true }), "Department")
    .map(({ Id, Name, Active }: any) => ({ Id, Name, Active })));
}

export async function listVendors(): Promise<any[]> {
  return withQbo(async () => queryResponseRows(await qboCall("findVendors", { fetchAll: true }), "Vendor")
    .map(({ Id, DisplayName, CompanyName, Active }: any) => ({ Id, Name: DisplayName || CompanyName, Active })));
}

export async function listCustomers(): Promise<any[]> {
  return withQbo(async () => queryResponseRows(await qboCall("findCustomers", { fetchAll: true }), "Customer")
    .map(({ Id, DisplayName, FullyQualifiedName, Active }: any) => ({ Id, Name: DisplayName, FullyQualifiedName, Active })));
}

export async function createJournalEntry(payload: any): Promise<any> {
  return withQbo(() => qboCall("createJournalEntry", payload));
}

export async function updateJournalEntry(payload: any): Promise<any> {
  return withQbo(() => qboCall("updateJournalEntry", payload));
}

export async function deleteJournalEntry(payload: any): Promise<any> {
  return withQbo(() => qboCall("deleteJournalEntry", payload));
}

export async function getJournalEntry(id: string): Promise<any> {
  return withQbo(() => qboCall("getJournalEntry", id));
}

export async function searchJournalEntries(criteria: any): Promise<any[]> {
  return withQbo(async () => queryResponseRows(await qboCall("findJournalEntries", criteria), "JournalEntry"));
}
