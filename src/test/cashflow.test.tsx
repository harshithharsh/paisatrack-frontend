import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CashFlowCard } from '@/components/CashFlowCard';

function renderWith(months: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ months }))));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><MemoryRouter><CashFlowCard /></MemoryRouter></QueryClientProvider>);
}

describe('<CashFlowCard>', () => {
  it("shows money in and out per month, with this month's savings in the header", async () => {
    renderWith([
      { month: '2026-10', income: 100000, expense: 30000, saved: 70000, transactions: 2 },
      { month: '2026-11', income: 100000, expense: 120000, saved: -20000, transactions: 2 },
    ]);
    expect(await screen.findByText('This month: overspent ₹20,000')).toBeInTheDocument();
    expect(screen.getByText('Money in')).toBeInTheDocument();
    expect(screen.getByText('Money out')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Nov: in ₹1,00,000, out ₹1,20,000/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Budget/ })).toHaveAttribute('href', '/budget');
  });

  it('asks for Budget entries when nothing is recorded', async () => {
    renderWith([{ month: '2026-11', income: 0, expense: 0, saved: 0, transactions: 0 }]);
    expect(await screen.findByText(/Record income and spending in Budget/)).toBeInTheDocument();
  });
});
