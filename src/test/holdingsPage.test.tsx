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
  it('shows KPI cards, paginates (25 per page by default), filters and switches to cards', async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByText('Day change')).toBeInTheDocument();
    expect(await screen.findByText('from 13 holdings')).toBeInTheDocument();

    const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(bodyRows()).toHaveLength(13);
    // Opens sorted by return, highest first.
    expect(screen.getByLabelText('Sort holdings')).toHaveValue('returnPct');
    expect(within(screen.getByRole('table')).getByRole('columnheader', { name: /Return/ })).toHaveAttribute('aria-sort', 'descending');
    await user.selectOptions(screen.getByLabelText('Rows per page'), '10');
    expect(bodyRows()).toHaveLength(10);
    expect(screen.getByText(/Showing 1–10 of 13 holdings/)).toBeInTheDocument();
    // Columns: invested and current value (no per-unit prices).
    expect(within(screen.getByRole('table')).queryByText('Avg price')).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByRole('button', { name: /Invested/ })).toBeInTheDocument();
    // A return bar replaces allocation.
    expect(within(screen.getByRole('table')).queryByText('Allocation')).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByRole('button', { name: /Return/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(bodyRows()).toHaveLength(3);

    await user.selectOptions(screen.getByLabelText('Filter by performance'), 'losers');
    expect(bodyRows()).toHaveLength(1);
    expect(within(bodyRows()[0]).getByText('HDFC ELSS')).toBeInTheDocument();
    // The tiles add up only what the filter shows: one holding, ₹950 now on ₹1,000 invested.
    expect(screen.getByText('Total holdings value').parentElement).toHaveTextContent('₹950');
    expect(screen.getByText('Total holdings value').parentElement).toHaveTextContent('1 holdings');
    expect(screen.getByText('Total invested').parentElement).toHaveTextContent('₹1,000');
    // No Account or Units columns (the Account filter still offers "Not specified")
    expect(within(screen.getByRole('table')).queryByRole('columnheader', { name: 'Account' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('table')).queryByRole('columnheader', { name: /Units/ })).not.toBeInTheDocument();
    expect(within(screen.getByLabelText('Filter by account')).getByRole('option', { name: 'Not specified' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Filter by performance'), 'all');
    await user.selectOptions(screen.getByLabelText('Filter by account'), 'Upstox');
    expect(screen.getByText(/Showing 1–6 of 6 holdings \(filtered from 13\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Card view' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Holdings' })).getAllByRole('listitem')).toHaveLength(6);
  });
});
