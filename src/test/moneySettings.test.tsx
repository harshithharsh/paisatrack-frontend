import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AccountsSettings, CurrencySelect, RewardsSettings } from '@/components/settings/MoneySettings';
import type { BudgetAccount } from '@/lib/api';
import { formatINR, formatINRCompact } from '@/lib/format';
import { getDisplay, saveDisplay } from '@/lib/display';

const account = (a: Partial<BudgetAccount>): BudgetAccount =>
  ({ id: 1, kind: 'bank', name: 'HDFC', balance: 52292, currency: 'INR', balanceInr: 52292, count: 0, ...a }) as BudgetAccount;

type Handler = (url: string, init?: RequestInit) => { status?: number; body?: unknown } | undefined;
function serve(handler: Handler) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const out = handler(url, init);
    return new Response(JSON.stringify(out?.body ?? {}), { status: out?.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
const renderWith = (ui: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
};

beforeEach(() => localStorage.clear());

describe('display currency', () => {
  it('shows ₹ by default and converts once another currency is chosen', () => {
    expect(formatINR(123456.78)).toBe('₹1,23,456.78');
    saveDisplay({ currency: 'SGD', perInr: 1 / 64 }, 'app');
    expect(formatINR(6400)).toBe('S$100.00');
    expect(formatINRCompact(6_400_000)).toBe('S$100.0K');
    saveDisplay({ currency: 'INR', perInr: 1 }, 'app');
    expect(formatINR(6400)).toBe('₹6,400.00');
  });
});

describe('Settings › Currency', () => {
  it('saves the default currency with today’s rate', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload, pathname: '/settings' });
    const fetchMock = serve((url) => (url.includes('/budget/fx') ? { body: { rates: { USD: 80 } } } : { body: { currency: 'USD' } }));
    renderWith(<CurrencySelect slot="app" />);
    fireEvent.change(screen.getByLabelText('Default currency'), { target: { value: 'USD' } });
    await waitFor(() => expect(reload).toHaveBeenCalled());
    const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/display' && init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ currency: 'USD' });
    expect(getDisplay('app')).toEqual({ currency: 'USD', perInr: 1 / 80 });
    vi.unstubAllGlobals();
  });

  it('says so when there is no rate, and changes nothing', async () => {
    const fetchMock = serve(() => ({ body: { rates: {} } }));
    renderWith(<CurrencySelect slot="budget" />);
    fireEvent.change(screen.getByLabelText('Budget currency'), { target: { value: 'EUR' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('no exchange rate for EUR');
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
    expect(getDisplay('budget').currency).toBe('INR');
  });
});

describe('Settings › Accounts', () => {
  const accounts = [account({}), account({ id: 2, kind: 'credit_card', name: 'Amex', balance: 1200 }), account({ id: null, name: 'Seen on a transaction' })];

  it('lists your accounts by type, with rename and remove', async () => {
    serve(() => ({ body: { accounts } }));
    renderWith(<AccountsSettings />);
    const banks = await screen.findByRole('region', { name: 'Bank accounts' });
    expect(within(banks).getByLabelText('Name of HDFC')).toHaveValue('HDFC');
    expect(within(banks).getByRole('button', { name: 'Remove HDFC' })).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Credit cards' })).getByText('Owes ₹1,200')).toBeInTheDocument();
    expect(screen.queryByText('Seen on a transaction')).not.toBeInTheDocument();
  });

  it('adds a credit card in any currency', async () => {
    const fetchMock = serve((url, init) => (init?.method === 'POST' ? { status: 201, body: account({ id: 3 }) } : { body: { accounts } }));
    renderWith(<AccountsSettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add credit card' }));
    const form = screen.getByRole('form', { name: 'Add account' });
    expect(within(form).getByLabelText('New account type')).toHaveValue('credit_card');
    fireEvent.change(within(form).getByLabelText('New account name'), { target: { value: 'DBS card' } });
    fireEvent.change(within(form).getByLabelText('New account currency'), { target: { value: 'SGD' } });
    fireEvent.change(within(form).getByLabelText('New account balance'), { target: { value: 'S$1,250.50' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add account' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/accounts' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ kind: 'credit_card', name: 'DBS card', balance: 1250.5, currency: 'SGD' });
    });
  });
});

describe('Settings › Reward programs', () => {
  it('adds a new program', async () => {
    const fetchMock = serve((_url, init) => (init?.method === 'POST' ? { status: 201, body: {} } : { body: { programs: [] } }));
    renderWith(<RewardsSettings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add program' }));
    const form = screen.getByRole('form', { name: 'Add reward program' });
    fireEvent.change(within(form).getByLabelText('Program name'), { target: { value: 'HDFC Regalia points' } });
    fireEvent.change(within(form).getByLabelText('Points'), { target: { value: '4,800' } });
    fireEvent.change(within(form).getByLabelText('Worth in rupees'), { target: { value: '1,440' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add program' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/rewards' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'HDFC Regalia points', points: 4800, value: 1440, expiresOn: null });
    });
  });
});
