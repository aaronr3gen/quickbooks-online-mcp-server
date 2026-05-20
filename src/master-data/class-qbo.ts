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

export interface ClassSummary {
  Id: string;
  Name?: string;
  FullyQualifiedName?: string;
  SubClass?: boolean;
  ParentRef?: { value: string; name?: string };
  Active?: boolean;
  SyncToken?: string;
}

export async function listClasses(): Promise<ClassSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Class?: ClassSummary[] } }>("findClasses", { fetchAll: true });
    return (res?.QueryResponse?.Class ?? []).map(({ Id, Name, FullyQualifiedName, SubClass, ParentRef, Active, SyncToken }) => ({
      Id, Name, FullyQualifiedName, SubClass, ParentRef, Active, SyncToken,
    }));
  });
}

export async function searchClasses(criteria: Record<string, unknown>): Promise<ClassSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Class?: ClassSummary[] } }>("findClasses", criteria);
    return res?.QueryResponse?.Class ?? [];
  });
}

export async function getClass(id: string): Promise<ClassSummary> {
  return withQbo(() => qboCall<ClassSummary>("getClass", id));
}

export async function createClass(payload: Record<string, unknown>): Promise<ClassSummary> {
  return withQbo(() => qboCall<ClassSummary>("createClass", payload));
}

export async function updateClass(payload: Record<string, unknown>): Promise<ClassSummary> {
  return withQbo(() => qboCall<ClassSummary>("updateClass", payload));
}
