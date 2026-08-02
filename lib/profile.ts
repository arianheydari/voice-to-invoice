import type { Invoice } from "./schema";

/**
 * The user's own business details, saved in the browser (localStorage) so the
 * "From" side of every invoice autofills. No backend needed for the MVP.
 */
export interface BusinessProfile {
  name: string;
  email: string;
  address: string;
  phone: string;
  currency: string;
  taxRate: number;
}

const KEY = "vti_business_profile";

export function emptyProfile(): BusinessProfile {
  return { name: "", email: "", address: "", phone: "", currency: "GBP", taxRate: 0 };
}

export function loadProfile(): BusinessProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    return { ...emptyProfile(), ...JSON.parse(raw) } as BusinessProfile;
  } catch {
    return null;
  }
}

export function saveProfile(profile: BusinessProfile): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, JSON.stringify(profile));
}

export function clearProfile(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}

export function hasProfile(p: BusinessProfile | null): boolean {
  return !!(p && (p.name || p.email || p.address || p.phone));
}

/**
 * Fill in the invoice's "From" side (and currency) from the saved profile,
 * only where the extraction left things blank. Never overwrites spoken values.
 */
export function applyProfile(invoice: Invoice, p: BusinessProfile | null): Invoice {
  if (!p) return invoice;
  return {
    ...invoice,
    from: {
      name: invoice.from.name || p.name,
      email: invoice.from.email || p.email,
      address: invoice.from.address || p.address,
      phone: invoice.from.phone || p.phone,
    },
    currency: invoice.currency || p.currency || "GBP",
    taxRate: invoice.taxRate || p.taxRate || 0,
  };
}
