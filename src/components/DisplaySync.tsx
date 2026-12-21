import { useEffect } from 'react';
import { api } from '@/lib/api';
import { getDisplay, perInrOf, saveDisplay, type DisplaySlot } from '@/lib/display';

/**
 * Keeps this browser's currencies in step with the ones saved on your account (set here or on the phone). When one
 * differs, it saves the new currency with today's rate and reloads once so every amount redraws in it.
 */
export function DisplaySync() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [app, budget] = await Promise.all([api.displayCurrency(), api.budgetCurrency()]);
        const want: Record<DisplaySlot, string> = { app: app.currency, budget: budget.currency };
        const stale = (['app', 'budget'] as const).filter((s) => getDisplay(s).currency !== want[s]);
        if (!stale.length || cancelled) return;
        const needsRate = stale.some((s) => want[s] !== 'INR');
        const rates = needsRate ? (await api.fx()).rates : {};
        let changed = false;
        for (const s of stale) {
          const perInr = perInrOf(want[s], rates);
          if (perInr === null) continue; // no rate today: keep showing ₹ rather than a wrong figure
          saveDisplay({ currency: want[s], perInr }, s);
          // Only reload if it stuck (no storage would otherwise reload forever).
          if (getDisplay(s).currency === want[s]) changed = true;
        }
        if (changed && !cancelled) window.location.reload();
      } catch {
        /* offline or signed out: keep what this browser has */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
