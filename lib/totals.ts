import type { Invoice } from "./schema";

/** Round to 2 decimal places, avoiding float dust (e.g. 1.005 -> 1.01). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function lineTotal(item: { quantity: number; unitPrice: number }): number {
  return round2((item.quantity || 0) * (item.unitPrice || 0));
}

/**
 * The single source of truth for invoice arithmetic. Never trust totals that
 * came from the transcript or the LLM — always derive them here.
 */
export function computeTotals(
  invoice: Pick<Invoice, "lineItems" | "taxRate">
): { subtotal: number; taxAmount: number; total: number } {
  const subtotal = round2(
    invoice.lineItems.reduce(
      (sum, it) => sum + (it.quantity || 0) * (it.unitPrice || 0),
      0
    )
  );
  const taxAmount = round2((subtotal * (invoice.taxRate || 0)) / 100);
  const total = round2(subtotal + taxAmount);
  return { subtotal, taxAmount, total };
}

/** Format an amount in the given currency, with a safe fallback for odd codes. */
export function formatMoney(amount: number, currency: string): string {
  const value = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: (currency || "GBP").toUpperCase(),
    }).format(value);
  } catch {
    return `${currency || ""} ${value.toFixed(2)}`.trim();
  }
}
