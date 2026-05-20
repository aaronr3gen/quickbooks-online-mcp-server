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

export interface VendorSummary {
  Id: string;
  DisplayName?: string;
  CompanyName?: string;
  Active?: boolean;
  SyncToken?: string;
}

export async function listVendors(): Promise<VendorSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Vendor?: VendorSummary[] } }>("findVendors", { fetchAll: true });
    return (res?.QueryResponse?.Vendor ?? []).map(({ Id, DisplayName, CompanyName, Active, SyncToken }) => ({
      Id, DisplayName, CompanyName, Active, SyncToken,
    }));
  });
}

export async function searchVendors(criteria: Record<string, unknown>): Promise<VendorSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { Vendor?: VendorSummary[] } }>("findVendors", criteria);
    return res?.QueryResponse?.Vendor ?? [];
  });
}

export async function getVendor(id: string): Promise<VendorSummary> {
  return withQbo(() => qboCall<VendorSummary>("getVendor", id));
}

export async function createVendor(payload: Record<string, unknown>): Promise<VendorSummary> {
  return withQbo(() => qboCall<VendorSummary>("createVendor", payload));
}

export async function updateVendor(payload: Record<string, unknown>): Promise<VendorSummary> {
  return withQbo(() => qboCall<VendorSummary>("updateVendor", payload));
}
