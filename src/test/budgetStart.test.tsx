import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BudgetPage } from '@/pages/BudgetPage';

const empty = {
  month: '2026-12', hasPlan: false, categories: [], transactions: [], transfers: [],
  totals: { plannedIncome: 0, plannedExpense: 0, unallocated: 0, actualIncome: 0, actualExpense: 0, transactions: 0 },
  accounts: [], fx: { usdInr: null, asOf: null }, savings: { source: 'indmoney', assetType: 'Savings Accounts', accounts: [], latestTotal: null, latestAt: null, startTotal: null, startAt: null, change: null },
};

describe('starting a budget', () => {
  it('offers to add categories, not an Excel import, when there is no budget yet', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/budget') ? empty : {}))));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><MemoryRouter><BudgetPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('No budget yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Add category/ })).toHaveLength(2);
    expect(screen.queryByText(/Excel/)).not.toBeInTheDocument();
  });
});
