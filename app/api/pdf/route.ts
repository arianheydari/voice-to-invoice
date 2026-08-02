import type { NextRequest } from "next/server";
import { InvoiceSchema } from "@/lib/schema";
import { buildInvoicePdf, normalizeLockMode } from "@/lib/pdf/build";

// pdfkit needs Node APIs (and is externalized in next.config), so no Edge.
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

    const watermarkText =
      typeof body?.watermarkText === "string" ? body.watermarkText : undefined;
    const lockMode = normalizeLockMode(body?.lockMode);

    const pdf = await buildInvoicePdf(parsed.data, { watermarkText, lockMode });

    const filename = `invoice-${parsed.data.invoiceNumber}.pdf`.replace(
      /[^a-zA-Z0-9._-]/g,
      "_"
    );

    return new Response(new Uint8Array(pdf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(pdf.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[pdf]", err);
    const message =
      err instanceof Error ? err.message : "PDF generation failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
