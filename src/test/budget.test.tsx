import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { BudgetResponse } from '@/lib/api';
import { groupByDay, monthLabel, monthProgress, parseAccountKey, parseEntry, shiftMonth, standing } from '@/lib/budget';
import { BudgetPage } from '@/pages/BudgetPage';
import { monthSeries, yearSeries } from '@/components/budget/LineTrend';

const budget: BudgetResponse = {
  month: '2026-10',
  hasPlan: true,
  categories: [
    { id: 1, name: 'Income', kind: 'income', position: 0, planned: 100000, actual: 100000, count: 1, unassigned: 0,
      items: [{ id: 11, categoryId: 1, name: 'Salary', planned: 100000, note: null, position: 0, actual: 100000, count: 1 }] },
    { id: 2, name: 'Daily Living', kind: 'expense', position: 1, planned: 15000, actual: 16000, count: 2, unassigned: 0,
      items: [
        { id: 21, categoryId: 2, name: 'Groceries', planned: 8000, note: 'Weekly shop', position: 0, actual: 16000, count: 2 },
        { id: 22, categoryId: 2, name: 'Fuel', planned: 7000, note: null, position: 1, actual: 0, count: 0 },
      ] },
    { id: 3, name: 'Bills', kind: 'expense', position: 2, planned: 3000, actual: 0, count: 0, unassigned: 0,
      items: [{ id: 31, categoryId: 3, name: 'Electricity', planned: 3000, note: null, position: 0, actual: 0, count: 0 }] },
  ],
  transactions: [
    { id: 3, date: '2026-10-20', amount: 6000, categoryId: 2, itemId: 21, account: { kind: 'credit_card', name: 'HDFC Regalia •• 1387' }, description: 'DMart', currency: 'INR', foreignAmount: null, fxRate: null, createdAt: '' },
    { id: 2, date: '2026-10-05', amount: 10000, categoryId: 2, itemId: 21, account: { kind: 'bank', name: 'HDFC Bank' }, description: null, currency: 'INR', foreignAmount: null, fxRate: null, createdAt: '' },
    { id: 1, date: '2026-10-01', amount: 100000, categoryId: 1, itemId: 11, account: { kind: 'bank', name: 'HDFC Bank' }, description: 'October salary', currency: 'INR', foreignAmount: null, fxRate: null, createdAt: '' },
  ],
  totals: { plannedIncome: 100000, plannedExpense: 18000, unallocated: 82000, actualIncome: 100000, actualExpense: 16000, transactions: 3 },
  accounts: [
    { id: 1, kind: 'bank', name: 'HDFC Bank', balance: 41500, currency: 'INR', balanceInr: 41500, balanceUpdatedAt: '2026-11-06T10:00:00Z',
      reference: { amount: 43000, dueDate: null, at: '2026-11-05T10:00:00Z', source: 'indmoney' }, spent: 10000, received: 100000, count: 2 },
    { id: 2, kind: 'credit_card', name: 'HDFC Regalia •• 1387', balance: 6000, currency: 'INR', balanceInr: 6000, balanceUpdatedAt: null,
      reference: { amount: 69852, dueDate: '2026-11-05', at: '2026-11-05T10:00:00Z', source: 'indmoney' }, spent: 6000, received: 0, count: 1 },
    { id: 3, kind: 'cash', name: 'Cash', balance: null, currency: 'INR', balanceInr: null, balanceUpdatedAt: null, reference: null, spent: 0, received: 0, count: 0 },
    { id: 4, kind: 'wallet', name: 'Shutterstock', balance: 5, currency: 'USD', balanceInr: 470, balanceUpdatedAt: null, reference: null, spent: 0, received: 0, count: 0 },
  ],
  fx: { usdInr: 94, asOf: '2026-11-07T00:00:00Z' },
  savings: { source: 'indmoney', assetType: 'Savings Accounts', accounts: [{ name: 'HDFC Bank', balance: 43000 }],
    latestTotal: 43000, latestAt: '2026-10-26T10:00:00Z', startTotal: 40000, startAt: '2026-10-01T10:00:00Z', change: 3000 },
};

function renderPage(body: unknown = budget, initialKind: 'income' | 'expense' = 'expense') {
  localStorage.clear();
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    // A line's history: Groceries in September and November.
    if (/\/budget\/items\/\d+\/history$/.test(url)) {
      return new Response(JSON.stringify({
        item: { id: 21, name: 'Groceries', planned: 8000 },
        months: [{ month: '2026-09', amount: 7000, count: 3 }, { month: '2026-10', amount: 16000, count: 2 }],
      }), { status: 200 });
    }
    return new Response(JSON.stringify(body), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><MemoryRouter><BudgetPage initialKind={initialKind} /></MemoryRouter></QueryClientProvider>);
  return fetchMock;
}

describe('budget helpers', () => {
  it('moves between months and knows how far through the month today is', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(monthLabel('2026-10')).toMatch(/October 2026/);
    expect(monthProgress('2026-10', new Date(2026, 9, 31))).toBe(1);
    expect(monthProgress('2026-09', new Date(2026, 9, 15))).toBeNull();
  });
  it('reads amounts and account keys', () => {
    expect(parseEntry('')).toBeNull();
    expect(parseEntry('₹2,450')).toBe(2450);
    expect(parseEntry('abc')).toBeUndefined();
    expect(parseAccountKey('credit_card:Axis: Flipkart')).toEqual({ kind: 'credit_card', name: 'Axis: Flipkart' });
  });
  it('words where a category stands: over budget, left, or income still to come', () => {
    expect(standing('expense', 8000, 9000)).toMatchObject({ over: true, text: '₹1,000 over' });
    expect(standing('expense', 8000, 2000)).toMatchObject({ over: false, text: '₹6,000 left', pct: 25 });
    expect(standing('income', 100000, 40000)).toMatchObject({ over: false, text: '₹60,000 to come' });
    expect(standing('income', 100000, 101670)).toMatchObject({ over: false, text: '+₹1,670 extra' });
    expect(standing('expense', 0, 500)).toMatchObject({ over: true, pct: Infinity });
  });
  it('groups transactions by day with money in and out', () => {
    const days = groupByDay(budget.transactions, (id) => budget.categories.find((c) => c.id === id)?.kind);
    expect(days.map((d) => [d.date, d.income, d.expense])).toEqual([['2026-10-20', 0, 6000], ['2026-10-05', 0, 10000], ['2026-10-01', 100000, 0]]);
  });
});

describe('line trend', () => {
  const h = [{ month: '2025-12', amount: 900, count: 1 }, { month: '2026-10', amount: 100000, count: 1 }, { month: '2026-11', amount: 4000, count: 2 }];
  it('shows the 12 months up to the month viewed, with ₹0 where nothing was recorded', () => {
    const s = monthSeries(h, '2026-11');
    expect(s).toHaveLength(12);
    expect(s[0]).toMatchObject({ key: '2025-12', amount: 900, label: 'Dec 25' });
    expect(s[1]).toMatchObject({ key: '2026-01', amount: 0, label: 'Jan 26' });
    expect(s.at(-1)).toMatchObject({ key: '2026-11', amount: 4000, count: 2, title: 'November 2026' });
  });
  it('adds up each year from the first year with anything recorded', () => {
    expect(yearSeries(h, '2026-11').map((p) => [p.key, p.amount, p.count])).toEqual([['2025', 900, 1], ['2026', 104000, 3]]);
    expect(yearSeries([], '2026-11').map((p) => p.key)).toEqual(['2026']);
  });
});

describe('<BudgetPage>', () => {
  // The page opens on this month, and its charts run up to it: keep "today" in the sample data's month.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-24T10:00:00+05:30'));
  });
  afterEach(() => vi.useRealTimers());

  it('shows each category as a bar, flags overspending, and each row has its own + button', async () => {
    renderPage();
    const bar = await screen.findByRole('progressbar', { name: 'Daily Living against plan' });
    expect(bar).toHaveAttribute('aria-valuetext', '107% used, ₹1,000 over');
    expect(screen.getByRole('progressbar', { name: 'Bills against plan' })).toHaveAttribute('aria-valuetext', '0% used, ₹3,000 left');
    // Only the list: no tiles or layout switch.
    expect(screen.queryByRole('button', { name: 'Tiles view' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Bills/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add transaction to Bills' }));
    expect(within(screen.getByRole('form', { name: 'Add transaction' })).getByLabelText(/^Category/)).toHaveValue('3');
  });

  it('opens a row to its lines as rings, a ring to its transactions, and steps back', async () => {
    renderPage();
    const row = await screen.findByRole('button', { name: /^Daily Living/ });
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');

    // The lines as rings, no transactions yet
    const rings = screen.getByRole('list', { name: 'Daily Living lines' });
    const groceries = within(rings).getByRole('button', { name: /^Open Groceries: ₹16,000 of ₹8,000, ₹8,000 over/ });
    expect(groceries).toHaveTextContent('200%');
    expect(within(rings).getByRole('button', { name: /^Open Fuel:/ })).toHaveTextContent('0%');
    expect(screen.queryByText('DMart')).not.toBeInTheDocument();

    // One line's trend and transactions
    fireEvent.click(groceries);
    expect(screen.getByRole('region', { name: 'Groceries' })).toBeInTheDocument();
    expect(screen.getByText('DMart')).toBeInTheDocument();
    expect(screen.queryByText('October salary')).not.toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /^Groceries by month: .*September 2026 ₹7,000, October 2026 ₹16,000/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Year' }));
    expect(screen.getByRole('img', { name: 'Groceries by year: 2026 ₹23,000' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to Daily Living' }));
    expect(screen.getByRole('list', { name: 'Daily Living lines' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Open Groceries/ })).toHaveFocus();

    // The row closes again
    fireEvent.click(row);
    expect(screen.queryByRole('list', { name: 'Daily Living lines' })).not.toBeInTheDocument();
  });

  it('lists all income (or all expenses) when you click its total at the top', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Show all income' }));
    expect(screen.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('All income')).toBeInTheDocument();
    expect(screen.getByText('October salary')).toBeInTheDocument();
    expect(screen.queryByText('DMart')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all expenses' }));
    expect(screen.getByText('DMart')).toBeInTheDocument();
    expect(screen.queryByText('October salary')).not.toBeInTheDocument();
  });

  it('opens on Income by default', async () => {
    renderPage(budget, 'income');
    expect(await screen.findByRole('tab', { name: /^Income/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('switches between expense and income categories, and the pie follows', async () => {
    renderPage();
    const expTab = await screen.findByRole('tab', { name: /^Expenses/ });
    expect(expTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('progressbar', { name: 'Daily Living against plan' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Income against plan' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^Income/ }));
    expect(screen.getByRole('progressbar', { name: 'Income against plan' })).toHaveAttribute('aria-valuetext', '100% used, All received');
    expect(screen.getByRole('progressbar', { name: 'All income against plan' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar', { name: 'Daily Living against plan' })).not.toBeInTheDocument();
    expect(screen.getByText('Income by category')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Received' })).toHaveAttribute('aria-selected', 'true');
  });

  it('adds a transaction against a line, paid from a credit card', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const form = screen.getByRole('form', { name: 'Add transaction' });
    fireEvent.click(within(form).getByRole('button', { name: 'Add transaction' }));
    expect(within(form).getByText('Enter an amount above ₹0')).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText(/^Amount/), { target: { value: '1,250' } });
    fireEvent.change(within(form).getByLabelText(/^Date/), { target: { value: '2026-10-21' } });
    fireEvent.change(within(form).getByLabelText(/^Category/), { target: { value: '2' } });
    fireEvent.change(within(form).getByLabelText(/^Line/), { target: { value: '22' } });
    fireEvent.change(within(form).getByLabelText(/^Paid from/), { target: { value: 'credit_card:HDFC Regalia •• 1387' } });
    fireEvent.change(within(form).getByLabelText(/^Description/), { target: { value: 'Petrol' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add transaction' }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/transactions' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({
        date: '2026-10-21', amount: 1250, categoryId: 2, itemId: 22,
        account: { kind: 'credit_card', name: 'HDFC Regalia •• 1387' }, description: 'Petrol', currency: 'INR', foreignAmount: null, fxRate: null,
      });
    });
  });

  it('opens Add transaction as a dialog that closes on Escape or Cancel', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const dialog = screen.getByRole('dialog', { name: 'Add transaction' });
    expect(within(dialog).getByLabelText(/^Amount/)).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add transaction' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('adds a transaction in dollars at today\'s rate, showing the rupee value', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add transaction' }));
    const form = screen.getByRole('form', { name: 'Add transaction' });
    fireEvent.click(within(form).getByRole('button', { name: 'Income' }));
    fireEvent.change(within(form).getByLabelText(/^Category/), { target: { value: '1' } });
    // Picking a dollar wallet switches the amount to dollars, with today's rate filled in.
    fireEvent.change(within(form).getByLabelText(/^Received in/), { target: { value: 'wallet:Shutterstock' } });
    expect(within(form).getByRole('button', { name: 'Dollars' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(form).getByLabelText('Rate, rupees per dollar')).toHaveValue('94');
    fireEvent.change(within(form).getByLabelText(/^Amount/), { target: { value: '5.16' } });
    fireEvent.change(within(form).getByLabelText('Rate, rupees per dollar'), { target: { value: '94.14' } });
    expect(within(form).getByText('= ₹485.76')).toBeInTheDocument();
    fireEvent.click(within(form).getByRole('button', { name: 'Add transaction' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/transactions' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
        amount: 485.76, currency: 'USD', foreignAmount: 5.16, fxRate: 94.14, account: { kind: 'wallet', name: 'Shutterstock' },
      });
    });
  });

  it('shows all transactions grouped by day in the Transactions view', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    expect(screen.getByText('October salary')).toBeInTheDocument();
    expect(screen.getAllByText('+₹1,00,000.00')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /Edit DMart/ }));
    expect(screen.getByRole('form', { name: 'Edit transaction' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Amount/)).toHaveValue('6,000');
  });

  it('adds a new category and asks before deleting one while editing the plan', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Edit plan/ }));
    fireEvent.click(screen.getByRole('button', { name: /Add category/ }));
    const form = screen.getByRole('form', { name: 'Add category' });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    expect(within(form).getByText('Give the category a name')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('New category name'), { target: { value: 'Pets' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/categories' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ name: 'Pets', kind: 'expense' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete category Bills' }));
    expect(screen.getByText('Delete with its 1 line and all its transactions?')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('asks you to import when there is no plan', async () => {
    renderPage({ ...budget, hasPlan: false, categories: [] });
    expect(await screen.findByText('No budget yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add transaction/ })).not.toBeInTheDocument();
  });
});

describe('<CategoryPie>', () => {
  it('splits expenses by category, shows the plan until something is spent, and folds small ones into Other', async () => {
    const { categoryShares } = await import('@/components/budget/CategoryPie');
    expect(categoryShares(budget.categories, 'spent')).toEqual([{ key: '2', name: 'Daily Living', value: 16000, share: 100 }]);
    expect(categoryShares(budget.categories, 'planned').map((r) => [r.name, Math.round(r.share)])).toEqual([['Daily Living', 83], ['Bills', 17]]);

    renderPage({ ...budget, transactions: [], categories: budget.categories.map((c) => ({ ...c, actual: 0, count: 0 })) });
    const list = await screen.findByRole('list', { name: 'Expenses by category, planned' });
    expect(within(list).getByText('Bills')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Planned' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Spent' }));
    expect(screen.getByText(/Nothing spent yet this month/)).toBeInTheDocument();
  });

  it('gives at most 6 categories their own colour and puts the rest in Other', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({
      id: 100 + i, name: `Cat ${i}`, kind: 'expense' as const, position: i, planned: 1000 * (11 - i), actual: 0, count: 0, unassigned: 0, items: [],
    }));
    renderPage({ ...budget, transactions: [], categories: many });
    const list = await screen.findByRole('list', { name: 'Expenses by category, planned' });
    const other = within(list).getByRole('button', { name: /^Other \(\d+\)$/ });
    expect(other).toHaveAttribute('aria-expanded', 'false');
    expect(within(list).queryByText('Cat 10')).not.toBeInTheDocument();
    fireEvent.click(other);
    expect(within(list).getByText('Cat 10')).toBeInTheDocument();
  });
});

describe('transfers', () => {
  const withTransfer = { ...budget, transfers: [
    { id: 7, date: '2026-10-25', amount: 6000, from: { kind: 'bank', name: 'HDFC Bank' }, to: { kind: 'credit_card', name: 'HDFC Regalia •• 1387' }, note: 'Card bill', createdAt: '' },
  ] } as BudgetResponse;

  it('adds a transfer between two of your accounts from Add transaction', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add transaction' }));
    fireEvent.click(within(screen.getByRole('form', { name: 'Add transaction' })).getByRole('button', { name: 'Transfer' }));
    const form = screen.getByRole('form', { name: 'Add transfer' });
    expect(screen.getByRole('dialog', { name: 'Add transfer' })).toBeInTheDocument();
    // With one card, paying it is the likely transfer: it starts as "To", and its dues can fill the amount.
    expect(within(form).getByLabelText('To')).toHaveValue('credit_card:HDFC Regalia •• 1387');
    fireEvent.click(within(form).getByRole('button', { name: 'Pay in full' }));
    expect(within(form).getByLabelText('Amount (₹)')).toHaveValue('6,000');

    // Same account twice is refused.
    fireEvent.change(within(form).getByLabelText('From'), { target: { value: 'credit_card:HDFC Regalia •• 1387' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add transfer' }));
    expect(within(form).getByText('Pick two different accounts')).toBeInTheDocument();

    fireEvent.change(within(form).getByLabelText('From'), { target: { value: 'bank:HDFC Bank' } });
    fireEvent.change(within(form).getByLabelText(/^Note/), { target: { value: 'October bill' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add transfer' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/transfers' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
        amount: 6000, from: { kind: 'bank', name: 'HDFC Bank' }, to: { kind: 'credit_card', name: 'HDFC Regalia •• 1387' }, note: 'October bill',
      });
    });
  });

  it('switches back to an expense or income', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Add transaction' }));
    fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
    fireEvent.click(within(screen.getByRole('form', { name: 'Add transfer' })).getByRole('button', { name: 'Income' }));
    const form = screen.getByRole('form', { name: 'Add transaction' });
    expect(within(form).getByRole('button', { name: 'Income' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('lists transfers with all transactions and under either account, not in money in or out, and edits them', async () => {
    const fetchMock = renderPage(withTransfer, 'income');
    fireEvent.click(await screen.findByRole('tab', { name: 'Transactions' }));
    const row = screen.getByRole('button', { name: 'Edit transfer from HDFC Bank to HDFC Regalia •• 1387, ₹6,000.00' });
    expect(row).toHaveTextContent('Card bill');

    // Under the bank account: there too. Under a category: not.
    fireEvent.click(screen.getByRole('button', { name: 'Accounts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show HDFC Bank transactions' }));
    expect(screen.getByRole('button', { name: /^Edit transfer from HDFC Bank/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all transactions, not just HDFC Bank' }));

    fireEvent.click(screen.getByRole('button', { name: /^Edit transfer from HDFC Bank/ }));
    const form = screen.getByRole('form', { name: 'Edit transfer' });
    // An existing transfer can't turn into a transaction.
    expect(within(form).queryByRole('button', { name: 'Expense' })).not.toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Amount (₹)'), { target: { value: '5,500' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/transfers/7' && init?.method === 'PUT');
      expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ amount: 5500, note: 'Card bill' });
    });
  });
});

describe('accounts', () => {
  it('reads typed balances and adds up real money, card dues and net', async () => {
    const { parseBalance, realMoney } = await import('@/components/budget/AccountsPanel');
    expect([parseBalance(''), parseBalance('₹1,25,000.50'), parseBalance('-200'), parseBalance('abc')]).toEqual([null, 125000.5, -200, undefined]);
    // Cash & Bank is banks and cash only; the wallet has its own total.
    expect(realMoney(budget.accounts)).toEqual({ money: 41500, owed: 6000, net: 35500, wallets: 470, entered: 3, total: 4 });
  });

  it('lists one account’s or one category’s transactions when you click it', async () => {
    renderPage(budget, 'income');
    fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show HDFC Bank transactions' }));
    // The left card switches to Transactions, just HDFC Bank's: the salary and the ₹10,000, not the card's DMart.
    expect(screen.getByRole('tab', { name: 'Transactions' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/^2 transactions/)).toBeInTheDocument();
    expect(screen.getByText('October salary')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Edit Groceries, ₹10,000/ })).toBeInTheDocument();
    expect(screen.queryByText('DMart')).not.toBeInTheDocument();
    // Clearing it shows them all again.
    fireEvent.click(screen.getByRole('button', { name: 'Show all transactions, not just HDFC Bank' }));
    expect(screen.getByText('DMart')).toBeInTheDocument();

    // An income category from the pie's list.
    fireEvent.click(screen.getByRole('button', { name: 'Back to income by category' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show Income transactions' }));
    expect(screen.getByText(/^1 transaction\b/)).toBeInTheDocument();
    expect(screen.getByText('October salary')).toBeInTheDocument();
    expect(screen.queryByText('DMart')).not.toBeInTheDocument();
    // Going back to Categories drops the filter.
    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Transactions' }));
    expect(screen.getByText('DMart')).toBeInTheDocument();
  });

  it('switches the pie card to your accounts, with INDmoney shown only for reference, and saves a typed balance', async () => {
    const fetchMock = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
    expect(screen.getByText('Accounts', { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Cash & Bank').nextSibling).toHaveTextContent('₹41,500');
    expect(screen.getByText('Net Available').nextSibling).toHaveTextContent('₹35,500');
    // Bank accounts and cash start open, cash right after the banks; cards, wallets and rewards start closed.
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(['Bank accounts', 'Cash and other', 'Credit cards', 'Wallets', 'Rewards']);
    expect(screen.getByLabelText('Balance of Cash')).toBeInTheDocument();
    expect(screen.queryByLabelText('Balance of Shutterstock')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Amount owed on HDFC Regalia •• 1387')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wallets' }));
    expect(screen.getAllByText('≈ ₹470')).toHaveLength(2); // the wallet row and the Wallets heading
    expect(screen.getByLabelText('Balance of Shutterstock')).toHaveValue('$5');
    expect(screen.getByRole('region', { name: 'Wallets' })).toHaveTextContent(/^Wallets≈ ₹470/);
    // Each group closes and opens from its heading; its total stays in view.
    const banks = screen.getByRole('region', { name: 'Bank accounts' });
    fireEvent.click(within(banks).getByRole('button', { name: 'Bank accounts' }));
    expect(within(banks).queryByLabelText('Balance of HDFC Bank')).not.toBeInTheDocument();
    expect(banks).toHaveTextContent('₹41,500');
    expect(JSON.parse(localStorage.getItem('pt.accounts.open')!)).toEqual({ wallet: true, bank: false });
    fireEvent.click(within(banks).getByRole('button', { name: 'Bank accounts' }));
    expect(screen.getByLabelText('Balance of HDFC Bank')).toBeInTheDocument();
    expect(screen.getByLabelText('Balance of HDFC Bank')).toHaveValue('₹41,500');
    // INDmoney's figure shows only where it differs from yours; the rest is in the name's tooltip.
    expect(screen.getByText('INDmoney ₹43,000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show HDFC Bank transactions' }).parentElement).toHaveAttribute('title', expect.stringContaining('−₹10,000 out this month'));
    expect(screen.getByRole('button', { name: 'Show Cash transactions' }).parentElement).not.toHaveAttribute('title');
    expect(screen.queryByRole('tab', { name: 'Planned' })).not.toBeInTheDocument();

    const cash = screen.getByLabelText('Balance of Cash');
    fireEvent.change(cash, { target: { value: '2,300' } });
    fireEvent.blur(cash);
    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/budget/accounts/3' && init?.method === 'PUT');
      expect(JSON.parse(String(put?.[1]?.body))).toEqual({ kind: 'cash', name: 'Cash', balance: 2300, currency: 'INR' });
    });
  });

  it('switches the pie between income and expenses, and goes to accounts and back', async () => {
    renderPage(budget, 'income');
    expect(await screen.findByText('Income by category')).toBeInTheDocument();
    const kinds = screen.getByRole('radiogroup', { name: 'Income or expenses' });
    expect(within(kinds).getByRole('radio', { name: 'Income' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('tab', { name: 'Received' })).toBeInTheDocument();
    fireEvent.click(within(kinds).getByRole('radio', { name: 'Expenses' }));
    expect(screen.getByText('Expenses by category')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Spent' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Accounts' }));
    expect(screen.getByText('Cash & Bank')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Income or expenses' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to expenses by category' }));
    expect(screen.getByText('Expenses by category')).toBeInTheDocument();
  });

  it('has no add or edit controls for accounts', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
    expect(screen.queryByRole('button', { name: 'Add account' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename or remove accounts' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });
});
