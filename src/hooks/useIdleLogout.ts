import { useEffect, useRef } from 'react';

/** Shared by every tab of the app in this browser, so using one tab keeps the others signed in too. */
const LAST_ACTIVE_KEY = 'paisatrack:last-active';
/** Set when the app signed you out for inactivity, so the log-in screen can say why. */
export const IDLE_NOTICE_KEY = 'paisatrack:idle-signed-out';
const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
const CHECK_MS = 30_000;
/** Activity is saved at most this often, so typing doesn't write to storage on every key. */
const SAVE_MS = 15_000;

const read = (): number | null => {
  try {
    const v = Number(localStorage.getItem(LAST_ACTIVE_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};
const write = (t: number) => {
  try {
    localStorage.setItem(LAST_ACTIVE_KEY, String(t));
  } catch {
    /* storage blocked: this tab still keeps its own time */
  }
};

/**
 * Signs you out after `minutes` without a click, key press, touch or scroll in any tab of the app. Checked every
 * 30 seconds and whenever the tab comes back into view (e.g. after the laptop wakes up). The server also ends a
 * sign-in unused for that long, in case the browser was closed.
 */
export function useIdleLogout(enabled: boolean, minutes: number, onIdle: () => void, now: () => number = Date.now) {
  const local = useRef(now());
  const fired = useRef(false);
  const idle = useRef(onIdle);
  idle.current = onIdle;

  useEffect(() => {
    if (!enabled || !(minutes > 0)) return;
    fired.current = false;
    local.current = now();
    write(local.current);
    const limit = minutes * 60_000;

    const active = () => {
      const t = now();
      if (t - local.current < SAVE_MS) return;
      local.current = t;
      write(t);
    };
    const check = () => {
      if (fired.current) return;
      const last = Math.max(local.current, read() ?? 0);
      if (now() - last >= limit) {
        fired.current = true;
        try {
          sessionStorage.setItem(IDLE_NOTICE_KEY, '1');
        } catch {
          /* the notice is only a nicety */
        }
        idle.current();
      }
    };
    const visible = () => {
      if (document.visibilityState === 'visible') check();
    };

    for (const e of EVENTS) window.addEventListener(e, active, { passive: true });
    document.addEventListener('visibilitychange', visible);
    const timer = window.setInterval(check, CHECK_MS);
    return () => {
      for (const e of EVENTS) window.removeEventListener(e, active);
      document.removeEventListener('visibilitychange', visible);
      window.clearInterval(timer);
    };
  }, [enabled, minutes, now]);
}

/** Reads and clears the "signed out for inactivity" notice. */
export function takeIdleNotice(): boolean {
  try {
    const had = sessionStorage.getItem(IDLE_NOTICE_KEY) === '1';
    sessionStorage.removeItem(IDLE_NOTICE_KEY);
    return had;
  } catch {
    return false;
  }
}
