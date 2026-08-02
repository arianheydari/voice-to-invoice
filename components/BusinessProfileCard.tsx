"use client";

import { useEffect, useState } from "react";
import {
  type BusinessProfile,
  emptyProfile,
  loadProfile,
  saveProfile,
  clearProfile,
  hasProfile,
} from "@/lib/profile";

const input =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
const label = "mb-1 block text-xs font-medium text-slate-500";

export default function BusinessProfileCard() {
  const [profile, setProfile] = useState<BusinessProfile>(emptyProfile());
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const p = loadProfile();
    if (p) {
      setProfile(p);
    } else {
      setOpen(true); // first run — nudge them to fill it in
    }
  }, []);

  const set = (patch: Partial<BusinessProfile>) => {
    setProfile((p) => ({ ...p, ...patch }));
    setSaved(false);
  };

  const onSave = () => {
    saveProfile(profile);
    setSaved(true);
    setOpen(false);
  };

  const onClear = () => {
    clearProfile();
    setProfile(emptyProfile());
    setSaved(false);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-3 text-left"
      >
        <span className="text-sm font-semibold text-slate-700">
          Your business
          <span className="ml-2 font-normal text-slate-400">
            {hasProfile(profile)
              ? `· ${profile.name || "saved"} — autofills every invoice`
              : "· set once, autofills every invoice"}
          </span>
        </span>
        <span className="text-slate-400">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-100 px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={label}>Business name</label>
              <input
                className={input}
                value={profile.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="Acme Roofing Ltd"
              />
            </div>
            <div>
              <label className={label}>Email</label>
              <input
                className={input}
                value={profile.email}
                onChange={(e) => set({ email: e.target.value })}
              />
            </div>
            <div>
              <label className={label}>Phone</label>
              <input
                className={input}
                value={profile.phone}
                onChange={(e) => set({ phone: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Address</label>
              <input
                className={input}
                value={profile.address}
                onChange={(e) => set({ address: e.target.value })}
              />
            </div>
            <div>
              <label className={label}>Default currency</label>
              <input
                className={`${input} uppercase`}
                maxLength={3}
                value={profile.currency}
                onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
              />
            </div>
            <div>
              <label className={label}>Default tax rate (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                className={input}
                value={profile.taxRate}
                onChange={(e) => set({ taxRate: Number(e.target.value) || 0 })}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClear}
              className="text-xs text-slate-400 hover:text-red-500"
            >
              Clear
            </button>
            <div className="flex items-center gap-3">
              {saved && <span className="text-xs text-green-600">Saved ✓</span>}
              <button
                type="button"
                onClick={onSave}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Save details
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            Stored only in this browser (localStorage). Never uploaded.
          </p>
        </div>
      )}
    </section>
  );
}
