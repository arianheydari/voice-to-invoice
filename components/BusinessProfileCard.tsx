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

export default function BusinessProfileCard() {
  const [profile, setProfile] = useState<BusinessProfile>(emptyProfile());
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const p = loadProfile();
    if (p) setProfile(p);
    else setOpen(true); // first run — nudge them to fill it in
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
    <section className="panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left"
      >
        <span className="flex items-center gap-2.5">
          <span className="eyebrow">Your business</span>
          <span className="text-[13px] text-ink-faint">
            {hasProfile(profile)
              ? `${profile.name || "saved"} — autofills every invoice`
              : "set once, autofills every invoice"}
          </span>
        </span>
        <span className="font-mono text-xs text-ink-faint">{open ? "–" : "+"}</span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-line px-5 py-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field className="sm:col-span-2" label="Business name">
              <input
                className="field"
                value={profile.name}
                onChange={(e) => set({ name: e.target.value })}
                placeholder="Acme Roofing Ltd"
              />
            </Field>
            <Field label="Email">
              <input className="field" value={profile.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field label="Phone">
              <input className="field" value={profile.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field className="sm:col-span-2" label="Address">
              <input className="field" value={profile.address} onChange={(e) => set({ address: e.target.value })} />
            </Field>
            <Field label="Default currency">
              <input
                className="field font-mono uppercase"
                maxLength={3}
                value={profile.currency}
                onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button type="button" onClick={onClear} className="font-mono text-[11px] uppercase tracking-wide text-ink-faint hover:text-danger">
              Clear
            </button>
            <div className="flex items-center gap-3">
              {saved && <span className="font-mono text-[11px] uppercase tracking-wide text-accent">Saved ✓</span>}
              <button type="button" onClick={onSave} className="btn btn-dark">
                Save details
              </button>
            </div>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-wide text-ink-faint">
            Stored only in this browser · never uploaded
          </p>
        </div>
      )}
    </section>
  );
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
    </label>
  );
}
