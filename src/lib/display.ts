/**
 * The currencies the web app shows amounts in, as on the phone. Amounts are kept in ₹ and converted for display at
 * today's rate. Saved on this browser and on the server (Settings → Currency); changing one reloads the page.
 *
 * - 'app': the default currency: every page shows amounts in it.
 * - 'budget': the budget currency: the Budget page shows amounts in it instead (and new entries start in it).
 */
export type DisplaySlot = 'app' | 'budget';

export interface DisplayCurrency {
  currency: string;
  /** Units of `currency` per ₹1 (today's rate); null when no rate is known, so amounts stay in ₹. */
  perInr: number | null;
}

const KEYS: Record<DisplaySlot, string> = { app: 'pt.pref.display', budget: 'pt.pref.display.budget' };
const INR: DisplayCurrency = { currency: 'INR', perInr: 1 };

// Parsed once per saved value: amounts are formatted many times a render.
const cache: Partial<Record<DisplaySlot, { raw: string | null; value: DisplayCurrency }>> = {};

function readSaved(slot: DisplaySlot): DisplayCurrency {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEYS[slot]);
  } catch {
    return INR;
  }
  const hit = cache[slot];
  if (hit && hit.raw === raw) return hit.value;
  let value = INR;
  try {
    const v = JSON.parse(raw ?? 'null');
    if (v && typeof v.currency === 'string') value = { currency: v.currency, perInr: typeof v.perInr === 'number' ? v.perInr : null };
  } catch {
    /* unreadable: ₹ */
  }
  cache[slot] = { raw, value };
  return value;
}

export const getDisplay = (slot: DisplaySlot): DisplayCurrency => readSaved(slot);

export function saveDisplay(d: DisplayCurrency, slot: DisplaySlot) {
  try {
    localStorage.setItem(KEYS[slot], JSON.stringify(d.currency === 'INR' ? INR : d));
  } catch {
    /* storage unavailable */
  }
}

/** Which slot applies right now: the Budget page uses the budget currency, every other page the default one. */
export const activeSlot = (): DisplaySlot =>
  typeof window !== 'undefined' && window.location.pathname.startsWith('/budget') ? 'budget' : 'app';

/** Does this part of the app show amounts in another currency than ₹ (with a rate to do it)? */
export const convertsDisplay = (slot: DisplaySlot = activeSlot()) => {
  const d = getDisplay(slot);
  return d.currency !== 'INR' && d.perInr !== null && d.perInr > 0;
};

/** Units of `currency` per ₹1 from the server's table of ₹ per unit; null when unknown. */
export function perInrOf(currency: string, rates: Record<string, number> | null | undefined): number | null {
  if (currency === 'INR') return 1;
  const inrPerUnit = rates?.[currency];
  return inrPerUnit && inrPerUnit > 0 ? 1 / inrPerUnit : null;
}
