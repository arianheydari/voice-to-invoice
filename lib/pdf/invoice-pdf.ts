import PDFDocument from "pdfkit";
import type { Invoice } from "../schema";
import { computeTotals, lineTotal, formatMoney } from "../totals";

export interface PdfOptions {
  /** Diagonal watermark text. Defaults to the business name, then "INVOICE". */
  watermarkText?: string;
  /** Apply the edit-lock (owner password + permission flags). Default true. */
  lock?: boolean;
}

// Palette
const INK = "#0f172a";
const MUTED = "#64748b";
const ACCENT = "#4f46e5";
const LINE = "#e2e8f0";
const HEADER_BG = "#f1f5f9";

/**
 * Render an invoice to a locked, watermarked PDF buffer using pdfkit.
 *
 * The lock is an OWNER-password + permission set (AES-256): the file opens
 * freely but standard viewers disallow editing, copying, and annotating.
 * This makes the PDF *hard* to edit, not impossible — see README for the
 * digital-signature route if true tamper-evidence is needed.
 */
export function generateInvoicePdf(
  invoice: Invoice,
  options: PdfOptions = {}
): Promise<Buffer> {
  const watermarkText =
    (options.watermarkText && options.watermarkText.trim()) ||
    invoice.from.name ||
    "INVOICE";
  const lock = options.lock !== false;
  const ownerPassword =
    process.env.PDF_OWNER_PASSWORD || "voice-to-invoice-owner";

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 50,
      // AES-256 requires this PDF version. Only meaningful when encrypting.
      pdfVersion: "1.7ext3",
      info: {
        Title: `Invoice ${invoice.invoiceNumber}`,
        Author: invoice.from.name || "Voice to Invoice",
        Creator: "Voice to Invoice",
      },
      ...(lock
        ? {
            ownerPassword,
            // No userPassword => opens without a prompt, but is restricted.
            permissions: {
              modifying: false,
              copying: false,
              annotating: false,
              fillingForms: false,
              contentAccessibility: true,
              documentAssembly: false,
              printing: "highResolution" as const,
            },
          }
        : {}),
    });

    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Stamp the watermark on every page (including ones added mid-table).
    doc.on("pageAdded", () => drawWatermark(doc, watermarkText));

    try {
      drawWatermark(doc, watermarkText); // first page
      drawInvoice(doc, invoice);
      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}

function drawWatermark(doc: PDFKit.PDFDocument, text: string) {
  if (!text) return;
  const { width, height } = doc.page;
  doc.save();
  doc.rotate(-45, { origin: [width / 2, height / 2] });
  doc
    .font("Helvetica-Bold")
    .fontSize(72)
    .fillColor(INK)
    .fillOpacity(0.06)
    .text(text.toUpperCase(), width / 2 - 350, height / 2 - 45, {
      width: 700,
      align: "center",
      lineBreak: false,
    });
  doc.restore();
  doc.fillOpacity(1).fillColor(INK);
}

function drawInvoice(doc: PDFKit.PDFDocument, invoice: Invoice) {
  const m = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const contentW = right - m;
  const currency = invoice.currency || "GBP";

  // ---- Header ------------------------------------------------------------
  doc.font("Helvetica-Bold").fontSize(30).fillColor(INK).text("INVOICE", m, m);

  const metaTop = m + 4;
  const metaLines: Array<[string, string]> = [
    ["Invoice #", invoice.invoiceNumber],
    ["Issue date", invoice.issueDate],
  ];
  if (invoice.dueDate) metaLines.push(["Due date", invoice.dueDate]);

  doc.fontSize(10);
  let my = metaTop;
  for (const [label, value] of metaLines) {
    doc.font("Helvetica").fillColor(MUTED).text(label, right - 260, my, {
      width: 120,
      align: "right",
    });
    doc.font("Helvetica-Bold").fillColor(INK).text(value, right - 135, my, {
      width: 135,
      align: "right",
    });
    my += 16;
  }

  const headerBottom = Math.max(m + 40, my) + 12;
  doc
    .moveTo(m, headerBottom)
    .lineTo(right, headerBottom)
    .lineWidth(1)
    .strokeColor(LINE)
    .stroke();

  // ---- Parties -----------------------------------------------------------
  const colGap = 24;
  const colW = (contentW - colGap) / 2;
  const partiesY = headerBottom + 18;

  drawParty(doc, "FROM", invoice.from, m, partiesY, colW);
  drawParty(doc, "BILL TO", invoice.to, m + colW + colGap, partiesY, colW);

  const fromH = partyHeight(doc, invoice.from, colW);
  const toH = partyHeight(doc, invoice.to, colW);
  let y = partiesY + 18 + Math.max(fromH, toH) + 24;

  // ---- Line items table --------------------------------------------------
  const colAmt = 90;
  const colUnit = 90;
  const colQty = 50;
  const colDesc = contentW - colAmt - colUnit - colQty;
  const xDesc = m;
  const xQty = m + colDesc;
  const xUnit = xQty + colQty;
  const xAmt = xUnit + colUnit;
  const pad = 8;

  const drawTableHeader = (yy: number): number => {
    doc.rect(m, yy, contentW, 22).fill(HEADER_BG);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED);
    doc.text("DESCRIPTION", xDesc + pad, yy + 7, { width: colDesc - pad });
    doc.text("QTY", xQty, yy + 7, { width: colQty, align: "right" });
    doc.text("UNIT", xUnit, yy + 7, { width: colUnit - pad, align: "right" });
    doc.text("AMOUNT", xAmt, yy + 7, { width: colAmt - pad, align: "right" });
    return yy + 22;
  };

  y = drawTableHeader(y);

  doc.font("Helvetica").fontSize(10).fillColor(INK);
  for (const item of invoice.lineItems) {
    const descH = doc.heightOfString(item.description || "-", {
      width: colDesc - pad * 2,
    });
    const rowH = Math.max(descH + 12, 24);

    // Page break if this row would overflow.
    if (y + rowH > doc.page.height - doc.page.margins.bottom - 40) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(y);
      doc.font("Helvetica").fontSize(10).fillColor(INK);
    }

    doc.fillColor(INK).font("Helvetica");
    doc.text(item.description || "-", xDesc + pad, y + 6, {
      width: colDesc - pad * 2,
    });
    doc.text(formatQty(item.quantity), xQty, y + 6, {
      width: colQty,
      align: "right",
    });
    doc.text(formatMoney(item.unitPrice, currency), xUnit, y + 6, {
      width: colUnit - pad,
      align: "right",
    });
    doc.text(formatMoney(lineTotal(item), currency), xAmt, y + 6, {
      width: colAmt - pad,
      align: "right",
    });

    y += rowH;
    doc.moveTo(m, y).lineTo(right, y).lineWidth(0.5).strokeColor(LINE).stroke();
  }

  // ---- Totals ------------------------------------------------------------
  const { subtotal, taxAmount, total } = computeTotals(invoice);
  const totalsX = xUnit - 40;
  const totalsW = right - totalsX;
  let ty = y + 14;

  const totalRow = (label: string, value: string, strong = false) => {
    doc
      .font(strong ? "Helvetica-Bold" : "Helvetica")
      .fontSize(strong ? 12 : 10)
      .fillColor(strong ? INK : MUTED)
      .text(label, totalsX, ty, { width: totalsW / 2, align: "left" });
    doc
      .font(strong ? "Helvetica-Bold" : "Helvetica")
      .fillColor(strong ? ACCENT : INK)
      .text(value, totalsX + totalsW / 2, ty, {
        width: totalsW / 2 - pad,
        align: "right",
      });
    ty += strong ? 22 : 18;
  };

  totalRow("Subtotal", formatMoney(subtotal, currency));
  totalRow(
    `VAT (${formatQty(invoice.taxRate)}%)`,
    formatMoney(taxAmount, currency)
  );
  doc
    .moveTo(totalsX, ty)
    .lineTo(right, ty)
    .lineWidth(1)
    .strokeColor(LINE)
    .stroke();
  ty += 8;
  totalRow("Total", formatMoney(total, currency), true);

  // ---- Notes -------------------------------------------------------------
  if (invoice.notes && invoice.notes.trim()) {
    const notesY = Math.max(ty + 24, y + 40);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text("NOTES", m, notesY);
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(INK)
      .text(invoice.notes.trim(), m, notesY + 14, { width: contentW });
  }
}

function drawParty(
  doc: PDFKit.PDFDocument,
  label: string,
  party: Invoice["from"],
  x: number,
  y: number,
  w: number
) {
  doc.font("Helvetica-Bold").fontSize(9).fillColor(MUTED).text(label, x, y, {
    width: w,
  });
  doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text(party.name || "-", x, y + 14, {
    width: w,
  });
  const details = [party.address, party.email, party.phone]
    .map((s) => (s || "").trim())
    .filter(Boolean)
    .join("\n");
  if (details) {
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(details, x, y + 32, {
      width: w,
    });
  }
}

function partyHeight(
  doc: PDFKit.PDFDocument,
  party: Invoice["from"],
  w: number
): number {
  const details = [party.address, party.email, party.phone]
    .map((s) => (s || "").trim())
    .filter(Boolean)
    .join("\n");
  let h = 14 + 16; // label + name
  if (details) {
    doc.font("Helvetica").fontSize(9);
    h += doc.heightOfString(details, { width: w }) + 4;
  }
  return h;
}

function formatQty(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : String(round(n, 2));
}

function round(n: number, dp: number): number {
  const f = Math.pow(10, dp);
  return Math.round(n * f) / f;
}
