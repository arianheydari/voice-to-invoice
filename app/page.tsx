"use client";

import { useState } from "react";
import Recorder from "@/components/Recorder";
import InvoiceForm from "@/components/InvoiceForm";
import BusinessProfileCard from "@/components/BusinessProfileCard";
import { type Invoice, todayISO } from "@/lib/schema";
import { loadProfile, applyProfile } from "@/lib/profile";

type Status = "idle" | "transcribing" | "extracting" | "generating";
type LockMode = "password" | "signature";

async function asError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || fallback;
  } catch {
    return fallback;
  }
}

export default function Home() {
  const [status, setStatus] = useState<Status>("idle");
  const [emailing, setEmailing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [manualText, setManualText] = useState("");

  const busy = status !== "idle";

  async function extractFrom(text: string) {
    setError(null);
    setNotice(null);
    setStatus("extracting");
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: text, today: todayISO() }),
      });
      if (!res.ok) throw new Error(await asError(res, "Extraction failed."));
      const data = await res.json();
      // Autofill "From" (and defaults) from the saved business profile.
      setInvoice(applyProfile(data.invoice, loadProfile()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed.");
    } finally {
      setStatus("idle");
    }
  }

  async function handleAudio(blob: Blob) {
    setError(null);
    setNotice(null);
    setStatus("transcribing");
    try {
      const fd = new FormData();
      fd.append("audio", blob, "recording.webm");
      const res = await fetch("/api/transcribe", { method: "POST", body: fd });
      if (!res.ok) throw new Error(await asError(res, "Transcription failed."));
      const data = await res.json();
      setTranscript(data.transcript);
      await extractFrom(data.transcript);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transcription failed.");
      setStatus("idle");
    }
  }

  function handleManual() {
    if (!manualText.trim()) return;
    setTranscript(manualText.trim());
    void extractFrom(manualText.trim());
  }

  async function handleGenerate(
    data: Invoice,
    watermarkText: string,
    lockMode: LockMode
  ) {
    setError(null);
    setNotice(null);
    setStatus("generating");
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoice: data, watermarkText, lockMode }),
      });
      if (!res.ok) throw new Error(await asError(res, "PDF generation failed."));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `invoice-${data.invoiceNumber}.pdf`.replace(
        /[^a-zA-Z0-9._-]/g,
        "_"
      );
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice(
        lockMode === "signature"
          ? "Downloaded a digitally signed (tamper-evident) PDF."
          : "Downloaded a password-locked PDF."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "PDF generation failed.");
    } finally {
      setStatus("idle");
    }
  }

  async function handleEmail(
    data: Invoice,
    watermarkText: string,
    lockMode: LockMode
  ) {
    setError(null);
    setNotice(null);
    setEmailing(true);
    try {
      const res = await fetch("/api/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoice: data, watermarkText, lockMode }),
      });
      if (!res.ok) throw new Error(await asError(res, "Sending failed."));
      const body = await res.json();
      setNotice(`Invoice emailed to ${body.to}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sending failed.");
    } finally {
      setEmailing(false);
    }
  }

  function reset() {
    setInvoice(null);
    setTranscript("");
    setManualText("");
    setError(null);
    setNotice(null);
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Voice <span className="text-indigo-600">→</span> Invoice
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Speak the job. Review the draft. Download or email a watermarked,
          locked PDF.
        </p>
      </header>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-6 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {notice}
        </div>
      )}

      {!invoice ? (
        <div className="space-y-6">
          <BusinessProfileCard />

          <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            {status === "transcribing" || status === "extracting" ? (
              <Busy
                label={
                  status === "transcribing"
                    ? "Transcribing your recording…"
                    : "Reading the details into an invoice…"
                }
              />
            ) : (
              <Recorder onAudio={handleAudio} disabled={busy} />
            )}
          </section>

          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            or type it
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <textarea
              rows={3}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              disabled={busy}
              placeholder='e.g. "Invoice Jane Smith for two hours of labour at £45 an hour plus £30 of parts, 20% VAT, due in 14 days."'
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            <div className="mt-3 flex justify-end">
              <button
                onClick={handleManual}
                disabled={busy || !manualText.trim()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                Create draft
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">
              Review &amp; edit
            </h2>
            <button
              onClick={reset}
              className="text-sm font-medium text-slate-500 hover:text-slate-800"
            >
              ← Start over
            </button>
          </div>

          {transcript && (
            <details className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <summary className="cursor-pointer font-medium text-slate-700">
                Transcript
              </summary>
              <p className="mt-2 whitespace-pre-wrap">{transcript}</p>
            </details>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <p className="mb-6 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700">
              Voice and AI can mishear figures — please check names and amounts
              before generating.
            </p>
            <InvoiceForm
              invoice={invoice}
              onGenerate={handleGenerate}
              onEmail={handleEmail}
              generating={status === "generating"}
              emailing={emailing}
            />
          </div>
        </div>
      )}
    </main>
  );
}

function Busy({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-6">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
      <p className="text-sm text-slate-500">{label}</p>
    </div>
  );
}
