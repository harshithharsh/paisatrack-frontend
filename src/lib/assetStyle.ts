/**
 * Soft tint + readable ink per asset class, for pills and avatars in the holdings list.
 * Identity is always carried by the text label too; colour is a secondary cue.
 */
export interface AssetStyle {
  bg: string;
  ink: string;
}

const STYLES: Record<string, AssetStyle> = {
  'Mutual Funds': { bg: '#e8f1fd', ink: '#1d5fb8' },
  'Indian Stocks': { bg: '#e6f7ef', ink: '#047857' },
  'US Stocks': { bg: '#e6f6f8', ink: '#0e7490' },
  Gold: { bg: '#fef7e1', ink: '#8a6100' },
  'Fixed Deposits': { bg: '#f1edfd', ink: '#5b45c9' },
  EPF: { bg: '#fdeef4', ink: '#b0386b' },
  NPS: { bg: '#fdeef4', ink: '#b0386b' },
  PPF: { bg: '#fdeef4', ink: '#b0386b' },
  'Savings Accounts': { bg: '#fff3e6', ink: '#a24f00' },
  'Cash Investments': { bg: '#fff3e6', ink: '#a24f00' },
  'Real Estate': { bg: '#eef2f6', ink: '#475569' },
  Vehicles: { bg: '#eef2f6', ink: '#475569' },
  Crypto: { bg: '#f3eefe', ink: '#6d28d9' },
  'Structured Bonds': { bg: '#eaf4ff', ink: '#1e40af' },
  Bonds: { bg: '#eaf4ff', ink: '#1e40af' },
};

const FALLBACK: AssetStyle[] = [
  { bg: '#eef2f6', ink: '#475569' },
  { bg: '#e6f6f8', ink: '#0e7490' },
  { bg: '#f1edfd', ink: '#5b45c9' },
  { bg: '#fff3e6', ink: '#a24f00' },
];

export function assetStyle(assetType: string): AssetStyle {
  if (STYLES[assetType]) return STYLES[assetType];
  let hash = 0;
  for (const c of assetType) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return FALLBACK[hash % FALLBACK.length];
}

/** Up to two initials from a holding name: "Tata Motors Ltd" → "TM". */
export function initialsOf(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase() || '•';
}
