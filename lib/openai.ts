import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import {
  type Invoice,
  todayISO,
  generateInvoiceNumber,
} from "./schema";

/**
 * Schema handed to OpenAI Structured Outputs. It intentionally differs from the
 * canonical InvoiceSchema: strict mode requires every field to be present, so
 * "optional" fields are modelled as `.nullable()` (present, possibly null) rather
 * than `.optional()`. We normalize the nulls back into a canonical Invoice below.
 */
const ExtractionSchema = z.object({
  invoiceNumber: z.string().nullable(),
  issueDate: z.string().nullable(),
  dueDate: z.string().nullable(),
  from: z.object({
    name: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  to: z.object({
    name: z.string().nullable(),
    email: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  currency: z.string().nullable(),
  lineItems: z.array(
    z.object({
      description: z.string(),
      quantity: z.number(),
      unitPrice: z.number(),
    })
  ),
  taxRate: z.number().nullable(),
  notes: z.string().nullable(),
});

/**
 * Build the client + model. Works with either a real OpenAI key or an
 * OpenRouter key (`sk-or-…`): OpenRouter is OpenAI-compatible, so we just point
 * the SDK at its base URL and use a namespaced model id. Override either with
 * OPENAI_BASE_URL / OPENAI_MODEL.
 */
function getClient(): { client: OpenAI; model: string } {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set. Add it to .env.local.");
  }

  const isOpenRouter = apiKey.startsWith("sk-or-");
  const baseURL =
    process.env.OPENAI_BASE_URL ||
    (isOpenRouter ? "https://openrouter.ai/api/v1" : undefined);
  const model =
    process.env.OPENAI_MODEL ||
    (isOpenRouter ? "openai/gpt-4o-mini" : "gpt-4o-mini");

  const client = new OpenAI({
    apiKey,
    baseURL,
    defaultHeaders: isOpenRouter
      ? { "HTTP-Referer": "https://localhost", "X-Title": "Voice to Invoice" }
      : undefined,
  });

  return { client, model };
}

const SYSTEM_PROMPT = `You convert a spoken description of work or goods into structured invoice data.

Rules:
- Extract ONLY what is stated or clearly implied. If something is not mentioned, use null. Never invent names, addresses, emails, phone numbers, or invoice numbers.
- lineItems: one entry per distinct billable item or service. "quantity" and "unitPrice" are plain numbers with no currency symbols.
  - "two hours at 45 an hour" -> quantity 2, unitPrice 45.
  - a lump sum like "30 pounds of parts" -> quantity 1, unitPrice 30.
- taxRate: the VAT percentage as a number (e.g. 20 for "20% VAT", 0 for "no VAT" / "zero-rated"). null if not mentioned (the app then applies the 20% UK standard rate).
- currency: an ISO code (GBP, USD, EUR, ...) inferred from words like pounds/dollars/euros. null if unclear.
- Dates: resolve relative expressions ("today", "next Friday", "net 30", "due in two weeks") to YYYY-MM-DD using the provided current date. null if not mentioned.
- Do NOT calculate totals. Only provide per-item quantity and unitPrice.`;

/**
 * Turn a transcript into a best-effort Invoice. May contain blank required
 * fields (e.g. an empty client name) — that is expected; the user fills the gaps
 * in the review form, and `/api/pdf` does the strict validation before rendering.
 */
export async function extractInvoice(
  transcript: string,
  today: string = todayISO()
): Promise<Invoice> {
  const { client, model } = getClient();

  const completion = await client.chat.completions.parse({
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Current date: ${today}\n\nTranscript:\n"""${transcript}"""`,
      },
    ],
    response_format: zodResponseFormat(ExtractionSchema, "invoice"),
  });

  const parsed = completion.choices[0]?.message?.parsed;
  if (!parsed) {
    throw new Error("Could not extract invoice details from the transcript.");
  }

  // Normalize nulls into a canonical Invoice with sensible fallbacks.
  return {
    invoiceNumber: parsed.invoiceNumber ?? generateInvoiceNumber(),
    issueDate: parsed.issueDate ?? today,
    dueDate: parsed.dueDate ?? "",
    from: {
      name: parsed.from.name ?? "",
      email: parsed.from.email ?? "",
      address: parsed.from.address ?? "",
      phone: parsed.from.phone ?? "",
    },
    to: {
      name: parsed.to.name ?? "",
      email: parsed.to.email ?? "",
      address: parsed.to.address ?? "",
      phone: parsed.to.phone ?? "",
    },
    currency: parsed.currency ?? "GBP",
    lineItems:
      parsed.lineItems.length > 0
        ? parsed.lineItems.map((it) => ({
            description: it.description ?? "",
            quantity: Number.isFinite(it.quantity) ? it.quantity : 1,
            unitPrice: Number.isFinite(it.unitPrice) ? it.unitPrice : 0,
          }))
        : [{ description: "", quantity: 1, unitPrice: 0 }],
    taxRate: parsed.taxRate ?? 20, // default to UK standard VAT when unstated
    notes: parsed.notes ?? "",
  };
}
