# Voice → Invoice

Speak a job, review the draft, download a **watermarked, edit-locked PDF invoice**.

Pipeline: **record/upload audio → Deepgram (transcribe) → OpenAI (extract fields) → review & edit → pdfkit (watermark + lock)**.

## Setup

1. Install deps (already done if scaffolded):
   ```bash
   npm install
   ```
2. Add your API keys to `.env.local`:
   ```
   DEEPGRAM_API_KEY=your_deepgram_key
   OPENAI_API_KEY=your_openai_key
   ```
   - Deepgram: https://console.deepgram.com/
   - OpenAI: https://platform.openai.com/api-keys
   - An **OpenRouter** key (`sk-or-…`) also works for `OPENAI_API_KEY` — it's
     auto-detected and routed to OpenRouter (`openai/gpt-4o-mini`).
3. Run the dev server:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

> No microphone or keys yet? You can still type a description in the **"or type it"**
> box (needs `OPENAI_API_KEY`), and PDF generation itself needs no keys at all.

## How it works

| Stage | File | Notes |
|-------|------|-------|
| Transcribe | `lib/deepgram.ts`, `app/api/transcribe/route.ts` | Deepgram Nova-3, `smart_format` on for clean numbers |
| Extract | `lib/openai.ts`, `app/api/extract/route.ts` | OpenAI Structured Outputs → Zod-shaped invoice |
| Contract | `lib/schema.ts` | The one `InvoiceSchema` shared by extract, form, and PDF |
| Maths | `lib/totals.ts` | Totals are **always recomputed here**, never trusted from the AI |
| PDF | `lib/pdf/invoice-pdf.ts`, `lib/pdf/build.ts`, `app/api/pdf/route.ts` | pdfkit layout + diagonal watermark; password-lock **or** digital signature |
| Sign | `lib/pdf/sign.ts` | node-forge cert + @signpdf → tamper-evident PDF |
| Email | `app/api/email/route.ts` | Resend: PDF emailed to the client as an attachment |
| Profile | `lib/profile.ts`, `components/BusinessProfileCard.tsx` | Your business details (localStorage) autofill every invoice's "From" |
| UI | `app/page.tsx`, `components/*` | Record/upload/type → review form → download or email |

## PDF protection — two modes

Choose per-invoice in the review form:

**1. Password lock (default).** Encrypted (AES-256) with an **owner password** and permission
flags that disable **editing, copying, and annotating**. Opens without a password, but standard
viewers honour the restrictions. This makes the PDF *hard* to edit, not impossible — a determined
user can strip owner-password permissions. Control the password with `PDF_OWNER_PASSWORD`.

**2. Digital signature (tamper-evident).** The PDF is cryptographically signed
(`adbe.pkcs7.detached`). Any byte changed after signing invalidates the signature in every
compliant viewer — genuine proof the document is unaltered. By default a **self-signed**
certificate is generated and cached at `./certs/signing.p12` (viewers show "signer not trusted",
but tamper-evidence still holds). For production, supply a real cert via `PDF_SIGNING_P12_BASE64`
(+ `PDF_SIGNING_P12_PASSPHRASE`).

> The two are mutually exclusive: signing needs pdf-lib to load the PDF, which it can't do once
> it's encrypted.

## Email the invoice

The **Email to client** button sends the PDF (in the chosen protection mode) to the client's
email via [Resend](https://resend.com). Set `RESEND_API_KEY` and `EMAIL_FROM` in `.env.local`
(the `from` must be a Resend-verified domain). Without a key, the button returns a clear
"not configured" message.

## Notes / gotchas

- `pdfkit` is listed in `serverExternalPackages` (next.config.ts) so Next doesn't bundle its
  font-metric files.
- The PDF/transcribe/extract routes run on the Node runtime (`export const runtime = "nodejs"`).
- On Vercel, serverless requests are capped (~4.5 MB). Short recordings are fine; for long
  audio, upload to blob storage first and pass a URL to Deepgram.

## Deploy

Deploy to Vercel and set `DEEPGRAM_API_KEY` and `OPENAI_API_KEY`. Optional:
`OPENAI_MODEL`, `OPENAI_BASE_URL`, `DEEPGRAM_MODEL`, `PDF_OWNER_PASSWORD`,
`RESEND_API_KEY` + `EMAIL_FROM` (email), and `PDF_SIGNING_P12_BASE64` +
`PDF_SIGNING_P12_PASSPHRASE` (a real signing cert, since the serverless filesystem
is ephemeral).
