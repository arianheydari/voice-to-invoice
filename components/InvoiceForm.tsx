"use client";

import { useState } from "react";
import { useForm, useFieldArray, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { InvoiceSchema, type Invoice } from "@/lib/schema";
import { computeTotals, formatMoney, lineTotal } from "@/lib/totals";

type LockMode = "password" | "signature";

interface InvoiceFormProps {
  invoice: Invoice;
  onGenerate: (invoice: Invoice, watermarkText: string, lockMode: LockMode) => void;
  onEmail: (invoice: Invoice, watermarkText: string, lockMode: LockMode) => void;
  generating: boolean;
  emailing: boolean;
}

export default function InvoiceForm({
  invoice,
  onGenerate,
  onEmail,
  generating,
  emailing,
}: InvoiceFormProps) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<Invoice>({
    resolver: zodResolver(InvoiceSchema) as Resolver<Invoice>,
    defaultValues: invoice,
    mode: "onBlur",
  });

  const { fields, append, remove } = useFieldArray({ control, name: "lineItems" });
  const [watermark, setWatermark] = useState(invoice.from.name || "INVOICE");
  const [lockMode, setLockMode] = useState<LockMode>("password");

  const values = watch();
  const currency = values.currency || "GBP";
  const totals = computeTotals({
    lineItems: (values.lineItems || []).map((li) => ({
      quantity: Number(li?.quantity) || 0,
      unitPrice: Number(li?.unitPrice) || 0,
      description: li?.description || "",
    })),
    taxRate: Number(values.taxRate) || 0,
  });

  const submit = handleSubmit((data) => onGenerate(data, watermark, lockMode));
  const emailInvoice = handleSubmit((data) => onEmail(data, watermark, lockMode));

  return (
    <form onSubmit={submit} className="space-y-9">
      {/* Meta */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Invoice №">
          <input className="field font-mono tabular-nums" {...register("invoiceNumber")} />
        </Field>
        <Field label="Issue date">
          <input type="date" className="field font-mono" {...register("issueDate")} />
        </Field>
        <Field label="Due date">
          <input type="date" className="field font-mono" {...register("dueDate")} />
        </Field>
        <Field label="Currency">
          <input className="field font-mono uppercase" maxLength={3} {...register("currency")} />
        </Field>
      </section>

      {/* Parties */}
      <section className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        <Party title="From" register={register} base="from" nameError={errors.from?.name?.message} />
        <Party title="Bill to" register={register} base="to" nameError={errors.to?.name?.message} />
      </section>

      {/* Line items — the ledger */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">Line items</p>
          <button
            type="button"
            onClick={() => append({ description: "", quantity: 1, unitPrice: 0 })}
            className="font-mono text-[12px] uppercase tracking-[0.12em] text-accent hover:underline"
          >
            + Add row
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-line-strong">
          <div className="hidden grid-cols-[1fr_70px_100px_100px_32px] gap-3 border-b border-line-strong bg-surface-sunk px-4 py-2.5 sm:grid">
            <span className="eyebrow">Description</span>
            <span className="eyebrow text-right">Qty</span>
            <span className="eyebrow text-right">Unit</span>
            <span className="eyebrow text-right">Amount</span>
            <span />
          </div>

          {fields.map((field, i) => (
            <div
              key={field.id}
              className="grid grid-cols-2 items-center gap-2 border-t border-line px-4 py-2.5 first:border-t-0 sm:grid-cols-[1fr_70px_100px_100px_32px] sm:gap-3"
            >
              <input
                className="field col-span-2 sm:col-span-1"
                placeholder="Description"
                {...register(`lineItems.${i}.description` as const)}
              />
              <input
                type="number"
                step="1"
                min="0"
                className="field text-right font-mono tabular-nums"
                {...register(`lineItems.${i}.quantity` as const, { valueAsNumber: true })}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                className="field text-right font-mono tabular-nums"
                {...register(`lineItems.${i}.unitPrice` as const, { valueAsNumber: true })}
              />
              <div className="text-right font-mono text-sm tabular-nums text-ink">
                {formatMoney(
                  lineTotal({
                    quantity: Number(values.lineItems?.[i]?.quantity) || 0,
                    unitPrice: Number(values.lineItems?.[i]?.unitPrice) || 0,
                  }),
                  currency
                )}
              </div>
              <button
                type="button"
                onClick={() => fields.length > 1 && remove(i)}
                disabled={fields.length <= 1}
                className="justify-self-end text-ink-faint transition hover:text-danger disabled:opacity-30"
                aria-label="Remove row"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {errors.lineItems && (
          <p className="mt-2 text-xs text-danger">
            Each row needs a description, quantity, and price.
          </p>
        )}
      </section>

      {/* Settings + receipt */}
      <section className="grid gap-8 md:grid-cols-2">
        <div className="space-y-5">
          <div className="w-36">
            <Field label="VAT %">
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                className="field font-mono tabular-nums"
                {...register("taxRate", { valueAsNumber: true })}
              />
            </Field>
          </div>
          <Field label="Notes">
            <textarea
              rows={2}
              className="field resize-none"
              placeholder="Payment terms, thank-you…"
              {...register("notes")}
            />
          </Field>
          <Field label="Watermark text">
            <input
              className="field"
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              placeholder="e.g. your business name"
            />
          </Field>
          <div>
            <p className="eyebrow mb-2">Protection</p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["password", "Password lock", "Edit / copy blocked"],
                  ["signature", "Digital signature", "Tamper-evident"],
                ] as const
              ).map(([mode, title, sub]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLockMode(mode)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition ${
                    lockMode === mode
                      ? "border-accent bg-accent-soft"
                      : "border-line-strong hover:border-ink-faint"
                  }`}
                >
                  <span
                    className={`block text-[13px] font-semibold ${
                      lockMode === mode ? "text-accent-deep" : "text-ink"
                    }`}
                  >
                    {title}
                  </span>
                  <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wide text-ink-faint">
                    {sub}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Receipt */}
        <div className="self-start rounded-xl border border-line-strong bg-surface-sunk p-6">
          <ReceiptRow label="Subtotal" value={formatMoney(totals.subtotal, currency)} />
          <ReceiptRow
            label={`VAT · ${Number(values.taxRate) || 0}%`}
            value={formatMoney(totals.taxAmount, currency)}
          />
          <div className="my-3 border-t border-dashed border-line-strong" />
          <div className="flex items-baseline justify-between">
            <span className="eyebrow">Total due</span>
            <span className="font-mono text-2xl font-semibold tabular-nums text-copper">
              {formatMoney(totals.total, currency)}
            </span>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-6">
        <button type="button" onClick={emailInvoice} disabled={emailing || generating} className="btn btn-ghost">
          {emailing ? "Sending…" : "Email to client"}
        </button>
        <button type="submit" disabled={generating || emailing} className="btn btn-primary">
          {generating
            ? "Generating…"
            : lockMode === "signature"
              ? "Generate signed PDF"
              : "Generate locked PDF"}
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between py-1.5">
      <span className="text-sm text-ink-soft">{label}</span>
      <span className="font-mono text-sm tabular-nums text-ink">{value}</span>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function Party({
  title,
  register,
  base,
  nameError,
}: {
  title: string;
  register: any;
  base: "from" | "to";
  nameError?: string;
}) {
  return (
    <div className="space-y-3">
      <p className="eyebrow flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        {title}
      </p>
      <Field label="Name">
        <input className="field" {...register(`${base}.name`)} />
      </Field>
      {nameError && <p className="-mt-1 text-xs text-danger">{nameError}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Email">
          <input className="field" {...register(`${base}.email`)} />
        </Field>
        <Field label="Phone">
          <input className="field" {...register(`${base}.phone`)} />
        </Field>
      </div>
      <Field label="Address">
        <input className="field" {...register(`${base}.address`)} />
      </Field>
    </div>
  );
}
