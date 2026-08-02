import type { Invoice } from "../schema";
import { generateInvoicePdf } from "./invoice-pdf";
import { signPdf } from "./sign";

export type LockMode = "password" | "signature";

export function normalizeLockMode(v: unknown): LockMode {
  return v === "signature" ? "signature" : "password";
}

/**
 * Build the final invoice PDF in the requested lock mode.
 * Shared by /api/pdf and /api/email so both behave identically.
 *
 *  - "password"  : encrypted + permission-locked (edit/copy/annotate blocked).
 *  - "signature" : unencrypted but cryptographically signed (tamper-evident).
 *
 * The two are mutually exclusive: signing needs pdf-lib to load the PDF, which
 * it can't do once it's encrypted.
 */
export async function buildInvoicePdf(
  invoice: Invoice,
  opts: { watermarkText?: string; lockMode?: LockMode } = {}
): Promise<Buffer> {
  const lockMode = normalizeLockMode(opts.lockMode);

  if (lockMode === "signature") {
    const unlocked = await generateInvoicePdf(invoice, {
      watermarkText: opts.watermarkText,
      lock: false,
    });
    return signPdf(unlocked, {
      name: invoice.from.name || "Voice to Invoice",
      contactInfo: invoice.from.email || "",
      reason: `Invoice ${invoice.invoiceNumber}`,
    });
  }

  return generateInvoicePdf(invoice, { watermarkText: opts.watermarkText });
}
