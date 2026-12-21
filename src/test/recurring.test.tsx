import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { RecurringPanel } from '@/components/budget/RecurringPanel';
import type { RecurringItem } from '@/lib/api';

const rent: RecurringItem = {
  id: 1, direction: 'out', name: 'House rent', amount: 25000, day: 5, dueDate: '2026-12-05',
  paid: null, overdue: true, streak: 14, count: 14, total: 350000,
};
const netflix: RecurringItem = {
  id: 2, direction: 'out', name: 'Netflix', amount: 649, day: 2, dueDate: '2026-12-02',
  paid: { month: '2026-12', date: '2026-12-02', amount: 649 }, overdue: false, streak: 3, count: 3, total: 1947,
};
const salary: RecurringItem = {
  id: 3, direction: 'in', name: 'Salary', amount: 90000, day: 1, dueDate: '2026-12-01',
  paid: { month: '2026-12', date: '2026-12-01', amount: 90000 }, overdue: false, streak: 6, count: 6, total: 540000,
};

function renderPanel(items: RecurringItem[] = [rent, netflix, salary]) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(init?.method && init.method !== 'GET' ? JSON.stringify(rent) : JSON.stringify({ month: '2026-12', items }), { status: init?.method === 'POST' ? 201 : 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RecurringPanel month="2026-12" /></QueryClientProvider>);
  return fetchMock;
}

describe('<RecurringPanel>', () => {
  // Countdowns are worked out from today's date: fix it at 21 Dec 2026.
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 11, 21, 10)); });
  afterEach(() => vi.useRealTimers());

  it('shows outgoing payments with status, streak and total paid', async () => {
    renderPanel();
    const row = (await screen.findByText('House rent')).closest('li')!;
    expect(within(row).getByText('₹25,000')).toBeInTheDocument();
    expect(within(row).getByText('Overdue by 16 days')).toBeInTheDocument();
    expect(within(row).getByText(/14× streak/)).toBeInTheDocument();
    expect(within(row).getByText(/₹3,50,000 paid so far/)).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'House rent: Not paid. Mark paid' })).toHaveTextContent('Mark paid');
    expect(within(screen.getByText('Netflix').closest('li')!).getByRole('button', { name: 'Netflix: Paid. Undo' })).toBeInTheDocument();
    expect(screen.getByText('of ₹25,649')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 to go')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Paid this month' })).toHaveAttribute('aria-valuenow', '3');
    expect(screen.queryByText('Salary')).not.toBeInTheDocument();
  });

  it('shows incoming as received, with how many times and on what date', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('tab', { name: 'Incoming' }));
    const row = screen.getByText('Salary').closest('li')!;
    expect(within(row).getByText('Received on 1 Dec')).toBeInTheDocument();
    expect(within(row).getByText(/Received 6×/)).toBeInTheDocument();
    expect(within(row).queryByText(/streak/)).not.toBeInTheDocument();
    expect(within(row).getByText(/₹5,40,000 received so far/)).toBeInTheDocument();
  });

  it('marks a month paid and adds a new payment', async () => {
    const fetchMock = renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'House rent: Not paid. Mark paid' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/recurring/1/payments' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ month: '2026-12' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const form = screen.getByRole('form', { name: 'Add outgoing payment' });
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Car EMI' } });
    fireEvent.change(within(form).getByLabelText('Amount (₹)'), { target: { value: '12,500' } });
    expect(within(form).getByLabelText('Due every month on')).toHaveDisplayValue('the 1st');
    fireEvent.change(within(form).getByLabelText('Due every month on'), { target: { value: '10' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/recurring' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'Car EMI', amount: 12500, day: 10, direction: 'out' });
    });
  });
});
