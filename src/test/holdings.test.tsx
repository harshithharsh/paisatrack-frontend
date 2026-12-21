import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HoldingsTable } from '@/components/HoldingsTable';
import { MemoryRouter } from 'react-router-dom';
import { DashboardTiles } from '@/components/SummaryCards';
import type { Holding, Summary } from '@/lib/api';
import { queryHoldings, summarizeByType } from '@/lib/holdings';

const mk = (o: Partial<Holding>): Holding => ({
  id: o.assetName!, assetName: 'X', assetType: 'Stocks', symbol: null, broker: null, currency: 'INR',
  currencyAssumed: false, quantity: 1, investedAmount: 100, currentValue: 100, profitLoss: 0, returnPct: 0, ...o,
});

const data = [
  mk({ assetName: 'Alpha Fund', assetType: 'Mutual Funds', currentValue: 300, investedAmount: 200, profitLoss: 100, returnPct: 50 }),
  mk({ assetName: 'Beta Corp', symbol: 'BETA', currentValue: 150, investedAmount: 200, profitLoss: -50, returnPct: -25 }),
  mk({ assetName: 'Gamma Ltd', currentValue: 500, investedAmount: null, profitLoss: null, returnPct: null }),
];

describe('queryHoldings', () => {
  it('sorts with missing values last in both directions', () => {
    const asc = queryHoldings(data, { search: '', assetType: 'all', sortKey: 'returnPct', sortDir: 'asc' });
    expect(asc.map((h) => h.assetName)).toEqual(['Beta Corp', 'Alpha Fund', 'Gamma Ltd']);
    const desc = queryHoldings(data, { search: '', assetType: 'all', sortKey: 'returnPct', sortDir: 'desc' });
    expect(desc.map((h) => h.assetName)).toEqual(['Alpha Fund', 'Beta Corp', 'Gamma Ltd']);
  });
  it('searches symbol and filters type', () => {
    expect(queryHoldings(data, { search: 'beta', assetType: 'all', sortKey: 'assetName', sortDir: 'asc' })).toHaveLength(1);
    expect(queryHoldings(data, { search: '', assetType: 'Mutual Funds', sortKey: 'assetName', sortDir: 'asc' })).toHaveLength(1);
  });
});

describe('summarizeByType', () => {
  it('computes P&L only over holdings with cost basis', () => {
    const stocks = summarizeByType(data).find((t) => t.assetType === 'Stocks')!;
    expect(stocks.currentValue).toBe(650);
    expect(stocks.investedCovered).toBe(200);
    expect(stocks.profitLoss).toBe(-50);
    expect(stocks.returnPct).toBe(-25);
  });
});

describe('<HoldingsTable>', () => {
  it('renders, searches, filters and sorts', async () => {
    const user = userEvent.setup();
    render(<HoldingsTable holdings={data} />);
    const rows = () => screen.getAllByRole('row').slice(1);
    expect(rows()).toHaveLength(3);
    // default sort: current value desc
    expect(within(rows()[0]).getByText('Gamma Ltd')).toBeInTheDocument();
    expect(within(rows()[0]).getAllByText('Unavailable').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Asset$/ }));
    expect(within(rows()[0]).getByText('Alpha Fund')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search holdings'), 'gamma');
    expect(rows()).toHaveLength(1);
    await user.clear(screen.getByLabelText('Search holdings'));

    await user.selectOptions(screen.getByLabelText('Filter by asset type'), 'Mutual Funds');
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('+₹100.00')).toHaveClass('text-gain-ink');
  });

  it('colours losses red', () => {
    render(<HoldingsTable holdings={[data[1]]} />);
    expect(screen.getByText('-₹50.00')).toHaveClass('text-loss-ink');
  });
});

describe('<DashboardTiles>', () => {
  it('shows Unavailable rather than zero for missing totals', () => {
    const s: Summary = {
      currency: 'INR', holdingsCount: 1, totalCurrentValue: 500, totalInvested: null, totalProfitLoss: null, returnPct: null,
      coverage: { withCurrentValue: 1, withCostBasis: 0, excludedOtherCurrency: 0 }, netWorth: null, liabilities: null,
    };
    render(<MemoryRouter><DashboardTiles summary={s} /></MemoryRouter>);
    expect(screen.getByText('₹500')).toBeInTheDocument();
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('0 of 1 report cost')).toBeInTheDocument();
  });
});

describe('<NetWorthCard>', () => {
  it('shows PaisaTrack’s net worth with its breakdown, and liabilities linking to the Liabilities page', async () => {
    const { DashboardTiles: NetWorthCard } = await import('@/components/SummaryCards');
    const { MemoryRouter } = await import('react-router-dom');
    const s: Summary = {
      currency: 'INR', holdingsCount: 1, totalCurrentValue: 1000, totalInvested: 500, totalProfitLoss: 500, returnPct: 100,
      coverage: { withCurrentValue: 1, withCostBasis: 1, excludedOtherCurrency: 0 },
      netWorth: { value: 81025610.07, source: 'paisatrack', assets: 82712317.07, liabilities: 1686707 }, liabilities: { value: 1686707, source: 'reported_by_indmoney' },
    };
    const { unmount } = render(<MemoryRouter><NetWorthCard summary={s} /></MemoryRouter>);
    expect(screen.getByText('₹8,10,25,610')).toBeInTheDocument();
    expect(screen.getByText('₹16,86,707')).toBeInTheDocument();
    expect(screen.queryByText(/assets − .* owed/)).not.toBeInTheDocument();
    expect(screen.getByText('Investments − Liabilities')).toBeInTheDocument();
    expect(screen.queryByText(/As reported by INDmoney/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Liabilities/ })).toHaveAttribute('href', '/liabilities');
    unmount();
    render(<MemoryRouter><NetWorthCard summary={{ ...s, netWorth: null, liabilities: null }} /></MemoryRouter>);
    expect(screen.getByText('No holdings yet')).toBeInTheDocument();
  });
});

describe('holdings helpers', () => {
  it('filters by account and performance', async () => {
    const { queryHoldings, accountsOf } = await import('@/lib/holdings');
    const rows = [
      mk({ assetName: 'A', broker: 'Upstox', profitLoss: 10 }),
      mk({ assetName: 'B', broker: 'INDmoney', profitLoss: -5 }),
      mk({ assetName: 'C', broker: 'Upstox', investedAmount: null, profitLoss: null }),
    ];
    const q = { search: '', assetType: 'all', sortKey: 'assetName' as const, sortDir: 'asc' as const };
    expect(accountsOf(rows)).toEqual(['INDmoney', 'Upstox']);
    expect(queryHoldings(rows, { ...q, account: 'Upstox' }).map((h) => h.assetName)).toEqual(['A', 'C']);
    expect(queryHoldings(rows, { ...q, performance: 'gainers' }).map((h) => h.assetName)).toEqual(['A']);
    expect(queryHoldings(rows, { ...q, performance: 'losers' }).map((h) => h.assetName)).toEqual(['B']);
    expect(queryHoldings(rows, { ...q, performance: 'no_cost' }).map((h) => h.assetName)).toEqual(['C']);
  });

  it('derives prices and day change % exactly, or not at all', async () => {
    const { avgPrice, currentPrice, dayChangePct } = await import('@/lib/holdings');
    expect(avgPrice(mk({ quantity: 4, investedAmount: 100 }))).toBe(25);
    expect(currentPrice(mk({ quantity: 4, currentValue: 120 }))).toBe(30);
    expect(avgPrice(mk({ quantity: null }))).toBeNull();
    expect(currentPrice(mk({ quantity: 0 }))).toBeNull();
    expect(dayChangePct(mk({ currentValue: 110, dayChange: 10 }))).toBeCloseTo(10, 6);
    expect(dayChangePct(mk({ dayChange: null }))).toBeNull();
  });

  it('paginates and lists pages with gaps', async () => {
    const { paginate, pageList } = await import('@/lib/holdings');
    const p = paginate(Array.from({ length: 23 }, (_, i) => i), 3, 10);
    expect(p).toMatchObject({ page: 3, pages: 3, from: 21, to: 23, total: 23 });
    expect(p.rows).toEqual([20, 21, 22]);
    expect(paginate([], 1, 10)).toMatchObject({ from: 0, to: 0, pages: 1 });
    expect(pageList(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageList(6, 12)).toEqual([1, null, 5, 6, 7, null, 12]);
  });
});

describe('search by initials', () => {
  it('finds IRFC and SBI by their initials but not random letters', async () => {
    const { queryHoldings, initialism } = await import('@/lib/holdings');
    expect(initialism('Indian Railway Finance Corporation Ltd')).toBe('irfc');
    expect(initialism('State Bank of India')).toBe('sbi');
    const rows = [
      mk({ assetName: 'Indian Railway Finance Corporation Ltd', symbol: 'INDS02886' }),
      mk({ assetName: 'State Bank of India', symbol: 'INDS1' }),
      mk({ assetName: 'Tata Motors Ltd', symbol: 'INDS2' }),
    ];
    const q = (search: string) =>
      queryHoldings(rows, { search, assetType: 'all', sortKey: 'assetName', sortDir: 'asc' }).map((h) => h.assetName);
    expect(q('IRFC')).toEqual(['Indian Railway Finance Corporation Ltd']);
    expect(q('irf')).toEqual(['Indian Railway Finance Corporation Ltd']);
    expect(q('sbi')).toEqual(['State Bank of India']);
    expect(q('railway')).toEqual(['Indian Railway Finance Corporation Ltd']);
    expect(q('xq')).toEqual([]);
  });
});

describe('Gain / loss tile', () => {
  it('shows the financial-assets return and the all-assets figure under the gain', () => {
    const s: Summary = {
      currency: 'INR', holdingsCount: 64, totalCurrentValue: 82630261, totalInvested: 2503703, totalProfitLoss: 80126558, returnPct: 3200.32,
      coverage: { withCurrentValue: 64, withCostBasis: 37, excludedOtherCurrency: 0 }, netWorth: null, liabilities: null,
      financial: { totalCurrentValue: 2153088, totalInvested: 1851530, totalProfitLoss: 301558, returnPct: 16.29, withCurrentValue: 61, withCostBasis: 34 },
    };
    render(<MemoryRouter><DashboardTiles summary={s} /></MemoryRouter>);
    expect(screen.getByText('Gain / loss')).toBeInTheDocument();
    expect(screen.getByText('+16.29%')).toBeInTheDocument();
    expect(screen.getByText('+3200.32%')).toBeInTheDocument();
  });
});
