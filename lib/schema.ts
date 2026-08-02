import { z } from "zod";

/**
 * The canonical invoice contract. Everything shares this:
 *  - `/api/extract` normalizes the model output into this shape
 *  - the review form is bound to it (react-hook-form + zodResolver)
 *  - `/api/pdf` validates against it (strict) before rendering
 *
 * NOTE: totals (subtotal / tax / grand total) are deliberately NOT stored here.
 * They are always recomputed from lineItems in `lib/totals.ts` so the maths is
 * correct even if the voice/AI step misheard a figure.
 */

export const PartySchema = z.object({
  name: z.string().min(1, "Required"),
  email: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export const LineItemSchema = z.object({
  description: z.string().min(1, "Required"),
  quantity: z.number().nonnegative(),
  unitPrice: z.number().nonnegative(),
});

export const InvoiceSchema = z.object({
  invoiceNumber: z.string().min(1, "Required"),
  issueDate: z.string().min(1, "Required"), // ISO date, YYYY-MM-DD
  dueDate: z.string().optional(),
  from: PartySchema,
  to: PartySchema,
  currency: z.string().min(1).default("GBP"),
  lineItems: z.array(LineItemSchema).min(1, "Add at least one line item"),
  taxRate: z.number().min(0).max(100).default(20), // VAT %, UK standard rate
  notes: z.string().optional(),
});

export type Invoice = z.infer<typeof InvoiceSchema>;
export type LineItem = z.infer<typeof LineItemSchema>;
export type Party = z.infer<typeof PartySchema>;

/** Today as an ISO date string (YYYY-MM-DD). */
export function todayISO(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** A reasonable default invoice number when none was spoken: INV-YYYYMMDD-XXXX. */
export function generateInvoiceNumber(date = new Date()): string {
  const ymd = todayISO(date).replace(/-/g, "");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-${ymd}-${rand}`;
}

/** A blank invoice for the form's initial/manual-entry state. */
export function emptyInvoice(): Invoice {
  return {
    invoiceNumber: generateInvoiceNumber(),
    issueDate: todayISO(),
    dueDate: "",
    from: { name: "", email: "", address: "", phone: "" },
    to: { name: "", email: "", address: "", phone: "" },
    currency: "GBP",
    lineItems: [{ description: "", quantity: 1, unitPrice: 0 }],
    taxRate: 20,
    notes: "",
  };
}
