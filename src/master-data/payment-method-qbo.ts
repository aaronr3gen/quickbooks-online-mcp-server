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

export interface PaymentMethodSummary {
  Id: string;
  Name?: string;
  Type?: string;
  Active?: boolean;
  SyncToken?: string;
}

export async function listPaymentMethods(): Promise<PaymentMethodSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { PaymentMethod?: PaymentMethodSummary[] } }>("findPaymentMethods", { fetchAll: true });
    return (res?.QueryResponse?.PaymentMethod ?? []).map(({ Id, Name, Type, Active, SyncToken }) => ({
      Id, Name, Type, Active, SyncToken,
    }));
  });
}

export async function searchPaymentMethods(criteria: Record<string, unknown>): Promise<PaymentMethodSummary[]> {
  return withQbo(async () => {
    const res = await qboCall<{ QueryResponse?: { PaymentMethod?: PaymentMethodSummary[] } }>("findPaymentMethods", criteria);
    return res?.QueryResponse?.PaymentMethod ?? [];
  });
}

export async function getPaymentMethod(id: string): Promise<PaymentMethodSummary> {
  return withQbo(() => qboCall<PaymentMethodSummary>("getPaymentMethod", id));
}

export async function createPaymentMethod(payload: Record<string, unknown>): Promise<PaymentMethodSummary> {
  return withQbo(() => qboCall<PaymentMethodSummary>("createPaymentMethod", payload));
}

export async function updatePaymentMethod(payload: Record<string, unknown>): Promise<PaymentMethodSummary> {
  return withQbo(() => qboCall<PaymentMethodSummary>("updatePaymentMethod", payload));
}
