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
    renderWith({ available: true, dataSource: 'indmoney', total: 5000, loansTotal: 5000, creditCardsTotal: 0, reportedTotal: 5000, reportedItemsTotal: 1000,
      items: [{ id: 'a', kind: 'loan', name: 'Bank A', detail: 'Home', amount: 1000, dueDate: null }] });
    expect(await screen.findByText(/don't add up/)).toBeInTheDocument();
  });

  it('explains when liabilities were not returned', async () => {
    renderWith({ available: false, dataSource: 'indmoney', reason: 'INDmoney did not return liabilities in the last sync.', items: [] });
    expect(await screen.findByText('Liabilities unavailable')).toBeInTheDocument();
  });
});

describe('manual liabilities on the Liabilities page', () => {
  it('lists your entries in the main tables with totals that include them', async () => {
    const body = {
      available: true, dataSource: 'indmoney', asOf: '2026-10-27T04:00:00Z', total: 1520000, loansTotal: 1500000, creditCardsTotal: 20000,
      reportedTotal: 1200000, reportedItemsTotal: 1200000, manualTotal: 320000,
      items: [
        { id: 'a', kind: 'loan', name: 'Union Bank of India', detail: null, amount: 1180000, dueDate: null },
        { id: 'manual-1', kind: 'loan', name: 'Car loan', detail: 'SBI', amount: 320000, dueDate: null, source: 'manual', manualId: 1 },
        { id: 'b', kind: 'credit_card', name: 'Card B', detail: 'Gold', amount: 20000, dueDate: '2099-01-01' },
      ],
    };
    renderWith(body);
    expect(await screen.findByText('Car loan')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByText(/incl. ₹3,20,000 added by you/)).toBeInTheDocument();
    // Loans table total = 11,80,000 + 3,20,000
    expect(screen.getAllByText('₹15,00,000.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/don't add up/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add liability/ })).toBeInTheDocument();
  });
});

describe('<ManualLiabilityForm>', () => {
  it('validates and submits a clean liability', async () => {
    const { ManualLiabilityForm } = await import('@/components/ManualLiabilities');
    const userEvent = (await import('@testing-library/user-event')).default;
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ManualLiabilityForm onSubmit={onSubmit} onCancel={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Add liability' }));
    expect(screen.getByText('Give it a name, e.g. Car loan')).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText('e.g. Car loan'), ' Car loan ');
    await user.type(screen.getByPlaceholderText('e.g. 3,20,000'), '3,20,000');
    await user.type(screen.getByPlaceholderText('e.g. SBI'), 'SBI');
    await user.selectOptions(screen.getByLabelText('Type'), 'loan');
    await user.click(screen.getByRole('button', { name: 'Add liability' }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Car loan', kind: 'loan', lender: 'SBI', amount: 320000, dueDate: null });
  });
});
