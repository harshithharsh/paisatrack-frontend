import { useEffect, useState } from 'react';

/** Light, Dark, or follow the device's own setting. */
export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_KEY = 'pt.theme';

export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

const systemDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

/** Puts the `dark` class on <html> when the choice (or the device, for System) is dark. */
export function applyTheme(choice: ThemeChoice = readTheme()) {
  const dark = choice === 'dark' || (choice === 'system' && systemDark());
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1220' : '#101828');
}

/** The current choice and a setter that saves it and repaints; System follows the device as it changes. */
export function useTheme(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>(readTheme);
  useEffect(() => {
    applyTheme(choice);
    if (choice !== 'system') return;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, [choice]);
  const set = (c: ThemeChoice) => {
    try {
      localStorage.setItem(THEME_KEY, c);
    } catch {
      /* storage unavailable: lasts for this visit */
    }
    setChoice(c);
  };
  return [choice, set];
}
