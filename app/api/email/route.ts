import type { NextRequest } from "next/server";
import { Resend } from "resend";
import { InvoiceSchema } from "@/lib/schema";
import { buildInvoicePdf, normalizeLockMode } from "@/lib/pdf/build";
import { computeTotals, formatMoney } from "@/lib/totals";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    const parsed = InvoiceSchema.safeParse(body?.invoice ?? body);
    if (!parsed.success) {
      return Response.json(
        {
          error: "Invoice is incomplete or invalid.",
          details: parsed.error.issues.map((i) => ({
            field: i.path.join("."),
            message: i.message,
          })),
        },
        { status: 400 }
      );
    }
    const invoice = parsed.data;

    const to = (invoice.to.email || "").trim();
    if (!to) {
      return Response.json(
        { error: "Add the client's email address before sending." },
        { status: 400 }
      );
    }

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return Response.json(
        {
          error:
            "Email isn't configured. Set RESEND_API_KEY (and EMAIL_FROM) in .env.local.",
        },
        { status: 501 }
      );
    }
    const from = process.env.EMAIL_FROM || "onboarding@resend.dev";

    const watermarkText =
      typeof body?.watermarkText === "string" ? body.watermarkText : undefined;
    const lockMode = normalizeLockMode(body?.lockMode);
    const pdf = await buildInvoicePdf(invoice, { watermarkText, lockMode });

    const { total } = computeTotals(invoice);
    const filename = `invoice-${invoice.invoiceNumber}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );

    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send({
      from,
      to,
      subject: `Invoice ${invoice.invoiceNumber} from ${invoice.from.name}`,
      html: emailHtml(invoice, formatMoney(total, invoice.currency)),
      attachments: [{ filename, content: pdf }],
    });

    if (error) {
      console.error("[email] resend error", error);
      return Response.json(
        { error: error.message || "Email provider rejected the request." },
        { status: 502 }
      );
    }

    return Response.json({ ok: true, id: data?.id, to });
  } catch (err) {
    console.error("[email]", err);
    const message = err instanceof Error ? err.message : "Sending failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}

function emailHtml(
  invoice: { from: { name: string }; to: { name: string }; invoiceNumber: string; dueDate?: string },
  totalFormatted: string
): string {
  return `
  <div style="font-family:Arial,sans-serif;font-size:14px;color:#0f172a;line-height:1.6">
    <p>Hi ${escapeHtml(invoice.to.name) || "there"},</p>
    <p>Please find attached invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong>
       for <strong>${escapeHtml(totalFormatted)}</strong>${
    invoice.dueDate ? `, due <strong>${escapeHtml(invoice.dueDate)}</strong>` : ""
  }.</p>
    <p>Thank you,<br/>${escapeHtml(invoice.from.name)}</p>
  </div>`;
}

function escapeHtml(s: string): string {
  return (s || "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}
