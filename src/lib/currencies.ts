import { CURRENCY_INFO, currencyInfo, POPULAR } from './currencyData';

/** Every currency, the popular ones first, then A–Z. Same codes as the backend and the phone app. */
export const CURRENCIES = [
  ...POPULAR.map((c) => currencyInfo(c)),
  ...CURRENCY_INFO.filter((c) => !POPULAR.includes(c.code)).sort((a, b) => a.name.localeCompare(b.name)),
];
