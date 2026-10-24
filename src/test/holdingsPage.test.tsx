import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Holding } from '@/lib/api';
import { HoldingsPage } from '@/pages/HoldingsPage';

const mk = (i: number, o: Partial<Holding> = {}): Holding => ({
  id: `h${i}`, assetName: `Stock ${String(i).padStart(2, '0')}`, assetType: 'Indian Stocks', symbol: `S${i}`, broker: i % 2 ? 'Upstox' : 'INDmoney',
  currency: 'INR', currencyAssumed: false, quantity: 10, investedAmount: 1000, currentValue: 1000 + i * 10,
  profitLoss: i * 10, returnPct: i, dayChange: 5, ...o,
});

function setup() {
  const holdings = [...Array.from({ length: 12 }, (_, i) => mk(i + 1)), mk(99, { assetName: 'HDFC ELSS', assetType: 'Mutual Funds', broker: null, profitLoss: -50, returnPct: -5, currentValue: 950, quantity: null })];
  const bodies: Record<string, unknown> = {
    '/api/portfolio/holdings': { available: true, dataSource: 'indmoney', asOf: '2026-10-24T05:52:00Z', holdings },
    '/api/dashboard/summary': { available: true, dataSource: 'indmoney', summary: {
      currency: 'INR', holdingsCount: 13, totalCurrentValue: 14730, totalInvested: 13000, totalProfitLoss: 730, returnPct: 5.62,
      coverage: { withCurrentValue: 13, withCostBasis: 13, excludedOtherCurrency: 0 }, netWorth: null, liabilities: null,
      dayChange: 65, dayChangePct: 0.44, dayChangeCoverage: 13 } },
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(bodies[url] ?? {}), { status: 200 })));
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><HoldingsPage /></MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('<HoldingsPage>', () => {
  it('shows KPI cards, paginates 10 per page, filters and switches to cards', async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByText('All Holdings')).toBeInTheDocument();
    expect(screen.getByText('Day change')).toBeInTheDocument();
    expect(await screen.findByText('from 13 holdings')).toBeInTheDocument();

    const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText(/Showing 1–10 of 13 holdings/)).toBeInTheDocument();
    // Avg price = 1000 / 10; current price = value / units; no units → dash
    expect(within(bodyRows()[0]).getByText('100.00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(bodyRows()).toHaveLength(3);

    await user.selectOptions(screen.getByLabelText('Filter by performance'), 'losers');
    expect(bodyRows()).toHaveLength(1);
    expect(within(bodyRows()[0]).getByText('HDFC ELSS')).toBeInTheDocument();
    // No broker: a dash in the table (the Account filter still offers "Not specified")
    expect(within(bodyRows()[0]).getAllByRole('cell')[2]).toHaveTextContent('—');
    expect(within(screen.getByLabelText('Filter by account')).getByRole('option', { name: 'Not specified' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by performance'), 'all');
    await user.selectOptions(screen.getByLabelText('Filter by account'), 'Upstox');
    expect(screen.getByText(/Showing 1–6 of 6 holdings \(filtered from 13\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Card view' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Holdings' })).getAllByRole('listitem')).toHaveLength(6);
  });
});
