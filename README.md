# PaisaTrack frontend

The web app for PaisaTrack: a read-only INDmoney portfolio dashboard. *Track today · Build tomorrow.*

- React 18, TypeScript, Vite, Tailwind CSS v4, shadcn-style components, Recharts
- Talks only to the [paisatrack-backend](https://github.com/harshithharsh/paisatrack-backend) API under `/api`. The frontend holds no secrets.

## Pages

- **Dashboard:** net worth and liabilities, investment totals, allocation donut (with a *Financial assets only* switch), goals progress, portfolio value over time (sync history with zoom: buttons, drag-to-zoom, an overview slider and a fit-to-values axis; or a what-if projection for 1, 2, 5 and 10 years at a return and monthly amount you choose), top holdings
- **Investments:** manual investments (add, edit, delete) and totals by asset class
- **Holdings:** KPI cards (value, invested, unrealized gain/loss, day change), filters by asset class, account and performance, sort, list or card view, pagination; avg and current price are derived from INDmoney's totals ÷ units
- **Liabilities:** loans and credit card dues from INDmoney, plus your own (Add liability), all summed in the totals
- **Budget:** your monthly plan imported from Excel, shown as a bar per category (red when over budget, with a Today marker), transactions recorded inside each category and tagged with the bank account or credit card used, a day-by-day transactions view, and your INDmoney bank balances and card dues
- **Goals:** goals counting asset types and/or specific holdings, with on-track status, on/off switch, close and reopen
- **Data Connections:** INDmoney sign-in, connection test, refresh and sync warnings; Upstox status, token expiry, test and setup steps

## Setup and run

```bash
npm install
npm run dev        # http://localhost:5173, proxies /api to http://localhost:4000
```

To point at a backend elsewhere, set `VITE_API_TARGET` (see `.env.example`).

## Theme

Brand colours are CSS variables in `src/index.css`. Primary navy `#101828`, primary green `#10B981`, bright green `#34D399`, gold accent `#F4C95D`, background `#F8FAFC`, cards `#FFFFFF`, secondary text `#64748B`, negative `#F87171`, borders `#E2E8F0`. Green, red and gold are used as given for fills, bars and badges; darker `*-ink` shades of the same hues are used for text so it stays readable (WCAG AA). The logo mark is `src/components/Logo.tsx` and `public/favicon.svg`.

## Tests

```bash
npm test           # Vitest + Testing Library, 54 tests
npm run build      # type-check and production build
```

## Layout

```
src/
  pages/        Dashboard, Investments, Holdings, Liabilities, Budget, Goals, Data Connections
  components/   cards, charts, goals, manual investments, layout, ui/ primitives
  hooks/        React Query hooks for the API
  lib/          API client, INR formatting, table logic, chart colours
  test/         Vitest suites
```

## Related repositories

| Repo | What's in it |
|---|---|
| [paisatrack-frontend](https://github.com/harshithharsh/paisatrack-frontend) | React web app |
| [paisatrack-backend](https://github.com/harshithharsh/paisatrack-backend) | API, INDmoney MCP adapter, PostgreSQL schema |
| [paisatrack-data](https://github.com/harshithharsh/paisatrack-data) | PostgreSQL data snapshot (private, personal financial data) |

To work on everything at once, clone the three side by side:

```bash
mkdir paisatrack && cd paisatrack
gh repo clone harshithharsh/paisatrack-frontend frontend
gh repo clone harshithharsh/paisatrack-backend backend
gh repo clone harshithharsh/paisatrack-data db
```
