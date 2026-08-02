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

const input =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
const label = "mb-1 block text-xs font-medium text-slate-500";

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

  const { fields, append, remove } = useFieldArray({
    control,
    name: "lineItems",
  });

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
    <form onSubmit={submit} className="space-y-8">
      {/* Meta */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <label className={label}>Invoice #</label>
          <input className={input} {...register("invoiceNumber")} />
        </div>
        <div>
          <label className={label}>Issue date</label>
          <input type="date" className={input} {...register("issueDate")} />
        </div>
        <div>
          <label className={label}>Due date</label>
          <input type="date" className={input} {...register("dueDate")} />
        </div>
        <div>
          <label className={label}>Currency</label>
          <input
            className={`${input} uppercase`}
            maxLength={3}
            {...register("currency")}
          />
        </div>
      </section>

      {/* Parties */}
      <section className="grid gap-6 md:grid-cols-2">
        <PartyFields
          title="From"
          register={register}
          base="from"
          nameError={errors.from?.name?.message}
        />
        <PartyFields
          title="Bill to"
          register={register}
          base="to"
          nameError={errors.to?.name?.message}
        />
      </section>

      {/* Line items */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-700">Line items</h3>
          <button
            type="button"
            onClick={() =>
              append({ description: "", quantity: 1, unitPrice: 0 })
            }
            className="text-sm font-medium text-indigo-600 hover:underline"
          >
            + Add item
          </button>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200">
          <div className="hidden grid-cols-[1fr_80px_110px_110px_36px] gap-2 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 sm:grid">
            <span>Description</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Unit price</span>
            <span className="text-right">Amount</span>
            <span />
          </div>

          {fields.map((field, i) => (
            <div
              key={field.id}
              className="grid grid-cols-2 gap-2 border-t border-slate-100 px-3 py-2 sm:grid-cols-[1fr_80px_110px_110px_36px] sm:items-center"
            >
              <div className="col-span-2 sm:col-span-1">
                <input
                  className={input}
                  placeholder="Description"
                  {...register(`lineItems.${i}.description` as const)}
                />
              </div>
              <input
                type="number"
                step="1"
                min="0"
                className={`${input} text-right`}
                {...register(`lineItems.${i}.quantity` as const, {
                  valueAsNumber: true,
                })}
              />
              <input
                type="number"
                step="0.01"
                min="0"
                className={`${input} text-right`}
                {...register(`lineItems.${i}.unitPrice` as const, {
                  valueAsNumber: true,
                })}
              />
              <div className="flex items-center justify-end pr-1 text-sm font-medium tabular-nums text-slate-700">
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
                className="justify-self-end text-slate-400 hover:text-red-500 disabled:opacity-30"
                disabled={fields.length <= 1}
                aria-label="Remove item"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        {errors.lineItems && (
          <p className="mt-1 text-xs text-red-600">
            Each item needs a description, quantity, and price.
          </p>
        )}
      </section>

      {/* Tax + notes + totals */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <div className="w-40">
            <label className={label}>Tax rate (%)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              className={input}
              {...register("taxRate", { valueAsNumber: true })}
            />
          </div>
          <div>
            <label className={label}>Notes</label>
            <textarea
              rows={3}
              className={input}
              placeholder="Payment terms, thank-you note…"
              {...register("notes")}
            />
          </div>
          <div>
            <label className={label}>PDF watermark text</label>
            <input
              className={input}
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              placeholder="e.g. your business name"
            />
          </div>
          <div>
            <label className={label}>PDF protection</label>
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
                  className={`rounded-md border px-3 py-2 text-left transition ${
                    lockMode === mode
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                      : "border-slate-300 text-slate-600 hover:border-slate-400"
                  }`}
                >
                  <span className="block text-xs font-semibold">{title}</span>
                  <span className="block text-[11px] opacity-80">{sub}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 p-5">
          <Row label="Subtotal" value={formatMoney(totals.subtotal, currency)} />
          <Row
            label={`Tax (${Number(values.taxRate) || 0}%)`}
            value={formatMoney(totals.taxAmount, currency)}
          />
          <div className="my-2 border-t border-slate-200" />
          <Row
            label="Total"
            value={formatMoney(totals.total, currency)}
            strong
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={emailInvoice}
          disabled={emailing || generating}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
        >
          {emailing ? "Sending…" : "Email to client"}
        </button>
        <button
          type="submit"
          disabled={generating || emailing}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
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

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1">
      <span
        className={
          strong ? "text-base font-semibold text-slate-900" : "text-sm text-slate-500"
        }
      >
        {label}
      </span>
      <span
        className={`tabular-nums ${
          strong ? "text-lg font-bold text-indigo-600" : "text-sm text-slate-800"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function PartyFields({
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
      <h3 className="text-sm font-semibold text-slate-700">{title}</h3>
      <div>
        <label className={label}>Name</label>
        <input className={input} {...register(`${base}.name`)} />
        {nameError && <p className="mt-1 text-xs text-red-600">{nameError}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={label}>Email</label>
          <input className={input} {...register(`${base}.email`)} />
        </div>
        <div>
          <label className={label}>Phone</label>
          <input className={input} {...register(`${base}.phone`)} />
        </div>
      </div>
      <div>
        <label className={label}>Address</label>
        <input className={input} {...register(`${base}.address`)} />
      </div>
    </div>
  );
}
