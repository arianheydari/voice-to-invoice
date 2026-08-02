"use client";

import { useState } from "react";
import Recorder from "@/components/Recorder";
import InvoiceForm from "@/components/InvoiceForm";
import BusinessProfileCard from "@/components/BusinessProfileCard";
import { type Invoice, todayISO } from "@/lib/schema";
import { loadProfile, applyProfile } from "@/lib/profile";

type Status = "idle" | "transcribing" | "extracting" | "generating";
type LockMode = "password" | "signature";

const STEPS = ["Speak", "Review", "Send"] as const;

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
          ? "Downloaded a digitally signed, tamper-evident PDF."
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

  const currentStep = invoice ? 2 : 1;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      {!invoice ? (
        <div className="rise space-y-8">
          {/* Hero — the thesis */}
          <header className="max-w-xl">
            <p className="eyebrow mb-4">Voice → Invoice</p>
            <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl">
              Say the job.
              <br />
              We&apos;ll cut the invoice.
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink-soft">
              Speak a few sentences. It transcribes, itemises the figures, and
              hands you a watermarked — or digitally signed — PDF to send.
            </p>
          </header>

          <Stepper current={currentStep} />

          <BusinessProfileCard />

          {/* Step 01 — Speak */}
          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <span className="eyebrow">
                <span className="text-accent">01</span> · Speak it
              </span>
            </div>
            <div className="px-6 py-8">
              {status === "transcribing" || status === "extracting" ? (
                <Busy
                  label={
                    status === "transcribing"
                      ? "Transcribing your recording…"
                      : "Itemising the details…"
                  }
                />
              ) : (
                <Recorder onAudio={handleAudio} disabled={busy} />
              )}
            </div>
          </section>

          {error && <Banner tone="danger">{error}</Banner>}
          {notice && <Banner tone="accent">{notice}</Banner>}

          {/* Or type it */}
          <section className="panel px-5 py-5">
            <p className="eyebrow mb-3">Or type it</p>
            <textarea
              rows={3}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              disabled={busy}
              placeholder='e.g. "Invoice Jane Smith for two hours of labour at £45 an hour plus £30 of parts, 20% VAT, due in 14 days."'
              className="field resize-none"
            />
            <div className="mt-3 flex justify-end">
              <button
                onClick={handleManual}
                disabled={busy || !manualText.trim()}
                className="btn btn-dark"
              >
                Create draft
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="rise space-y-8">
          <Stepper current={currentStep} />

          <div className="flex items-end justify-between">
            <div>
              <p className="eyebrow mb-2">
                <span className="text-accent">02</span> · Review &amp; edit
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
                Check the figures
              </h2>
            </div>
            <button
              onClick={reset}
              className="font-mono text-[12px] uppercase tracking-[0.12em] text-ink-faint hover:text-ink"
            >
              ← Start over
            </button>
          </div>

          {error && <Banner tone="danger">{error}</Banner>}
          {notice && <Banner tone="accent">{notice}</Banner>}

          {transcript && (
            <details className="panel px-5 py-3 text-sm text-ink-soft">
              <summary className="eyebrow cursor-pointer">
                Heard transcript
              </summary>
              <p className="mt-3 leading-relaxed">{transcript}</p>
            </details>
          )}

          <div className="panel overflow-hidden">
            <p className="border-b border-line bg-surface-sunk px-6 py-3 text-[13px] text-copper">
              Voice and AI can mishear figures — check names and amounts before
              you generate.
            </p>
            <div className="px-5 py-6 sm:px-7">
              <InvoiceForm
                invoice={invoice}
                onGenerate={handleGenerate}
                onEmail={handleEmail}
                generating={status === "generating"}
                emailing={emailing}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-2 font-mono text-[12px]">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const active = n === current;
        const done = n < current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex items-center gap-2 rounded-full border px-3 py-1 tracking-wide transition ${
                active
                  ? "border-accent bg-accent-soft text-accent"
                  : done
                    ? "border-line-strong text-ink-soft"
                    : "border-line text-ink-faint"
              }`}
            >
              <span className="tabular-nums">
                {done ? "✓" : String(n).padStart(2, "0")}
              </span>
              <span className="uppercase tracking-[0.1em]">{label}</span>
            </span>
            {n < STEPS.length && (
              <span className="h-px w-4 bg-line-strong" aria-hidden />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Banner({
  tone,
  children,
}: {
  tone: "danger" | "accent";
  children: React.ReactNode;
}) {
  const styles =
    tone === "danger"
      ? "border-danger/25 bg-danger/8 text-danger"
      : "border-accent/25 bg-accent-soft text-accent-deep";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

function Busy({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-8">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
      <p className="font-mono text-[13px] tracking-wide text-ink-soft">
        {label}
      </p>
    </div>
  );
}
