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

export interface DepartmentSummary {
  Id: string;
  Name?: string;
  FullyQualifiedName?: string;
  SubDepartment?: boolean;
  ParentRef?: { value: string; name?: string };
  Active?: boolean;
  SyncToken?: string;
}

export async function listDepartments(): Promise<DepartmentSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Department?: DepartmentSummary[] } }>("findDepartments", { fetchAll: true });
    return (res?.QueryResponse?.Department ?? []).map(({ Id, Name, FullyQualifiedName, SubDepartment, ParentRef, Active, SyncToken }) => ({
      Id, Name, FullyQualifiedName, SubDepartment, ParentRef, Active, SyncToken,
    }));
  });
}

export async function searchDepartments(criteria: Record<string, unknown>): Promise<DepartmentSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Department?: DepartmentSummary[] } }>("findDepartments", criteria);
    return res?.QueryResponse?.Department ?? [];
  });
}

export async function getDepartment(id: string): Promise<DepartmentSummary> {
  return withQbo(() => qboCall<DepartmentSummary>("getDepartment", id));
}

export async function createDepartment(payload: Record<string, unknown>): Promise<DepartmentSummary> {
  return withQbo(() => qboCall<DepartmentSummary>("createDepartment", payload));
}

export async function updateDepartment(payload: Record<string, unknown>): Promise<DepartmentSummary> {
  return withQbo(() => qboCall<DepartmentSummary>("updateDepartment", payload));
}
