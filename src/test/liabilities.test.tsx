import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LiabilitiesPage } from '@/pages/LiabilitiesPage';

function renderWith(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}><MemoryRouter><LiabilitiesPage /></MemoryRouter></QueryClientProvider>,
  );
}

describe('<LiabilitiesPage>', () => {
  it('shows totals, loans and cards, with Unavailable for missing values', async () => {
    renderWith({
      available: true, dataSource: 'indmoney', asOf: '2026-10-24T04:00:00Z', source: 'reported_by_indmoney',
      total: 1200, loansTotal: 1000, creditCardsTotal: 200, itemsTotal: 1200,
      items: [
        { id: 'a', kind: 'loan', name: 'Bank A', detail: null, amount: 1000, dueDate: null },
        { id: 'b', kind: 'credit_card', name: 'Card B', detail: 'Gold', amount: null, dueDate: '2099-01-01' },
      ],
    });
    expect(await screen.findByText('Bank A')).toBeInTheDocument();
    expect(screen.getByText('₹1,200.00')).toBeInTheDocument();
    expect(screen.getByText('Not specified')).toBeInTheDocument();
    expect(screen.getByText('Card B')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
    expect(screen.queryByText(/don't add up/)).not.toBeInTheDocument();
  });

  it('warns when listed accounts do not match the reported total', async () => {
    renderWith({ available: true, dataSource: 'indmoney', total: 5000, loansTotal: 5000, creditCardsTotal: 0, itemsTotal: 1000,
      items: [{ id: 'a', kind: 'loan', name: 'Bank A', detail: 'Home', amount: 1000, dueDate: null }] });
    expect(await screen.findByText(/don't add up/)).toBeInTheDocument();
  });

  it('explains when liabilities were not returned', async () => {
    renderWith({ available: false, dataSource: 'indmoney', reason: 'INDmoney did not return liabilities in the last sync.', items: [] });
    expect(await screen.findByText('Liabilities unavailable')).toBeInTheDocument();
  });
});
