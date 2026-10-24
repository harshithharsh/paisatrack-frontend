import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GoalForm, parseAmount, validateGoal } from '@/components/GoalForm';
import { GoalsChart } from '@/components/GoalProgress';
import type { GoalProgress } from '@/lib/api';

const g = (o: Partial<GoalProgress>): GoalProgress => ({
  id: 1, name: 'Retirement', targetAmount: 1000000, targetDate: '2045-01-01', assetTypes: ['EPF'], holdings: [], missingHoldings: [],
  createdAt: '', updatedAt: '', currentAmount: 250000, progressPct: 25, remainingAmount: 750000,
  monthsLeft: 218, monthlyNeeded: 3440.37, status: 'on_track', missingAssetTypes: [], startAmount: 200000,
  startDate: '2026-01-01', closedAt: null, closedAmount: null, enabled: true, expectedAmount: 240000, expectedPct: 24, shortfall: 0, ...o,
});

describe('goal form helpers', () => {
  it('parses Indian-formatted amounts', () => {
    expect(parseAmount('50,00,000')).toBe(5000000);
    expect(parseAmount('₹1,500.50')).toBe(1500.5);
    expect([parseAmount('0'), parseAmount('abc'), parseAmount('-5')]).toEqual([null, null, null]);
  });
  it('validates every field', () => {
    expect(Object.keys(validateGoal({ name: '', amount: '', date: '', types: [] })).sort()).toEqual(['amount', 'date', 'name', 'types']);
    expect(validateGoal({ name: 'A', amount: '10', date: '2030-01-01', types: ['EPF'] })).toEqual({});
  });
});

describe('<GoalForm>', () => {
  it('shows errors, previews what counts today, and submits a clean goal', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <GoalForm
        available={[{ assetType: 'EPF', currentValue: 200000 }, { assetType: 'Gold', currentValue: 50000 }]}
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Add goal' }));
    expect(screen.getByText('Give the goal a name')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText('e.g. Retirement'), '  House  ');
    await user.type(screen.getByPlaceholderText('e.g. 50,00,000'), '10,00,000');
    await user.type(screen.getByLabelText(/^Target date/), '2030-06-30');
    await user.click(screen.getByRole('checkbox', { name: /EPF/ }));
    expect(screen.getByText(/20% of target/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add goal' }));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'House', targetAmount: 1000000, targetDate: '2030-06-30', assetTypes: ['EPF'], holdings: [] });
  });
});

describe('<GoalsChart>', () => {
  it('renders a meter per goal with status label, capped at 100%', () => {
    render(<GoalsChart goals={[g({}), g({ id: 2, name: 'Car', progressPct: 140, currentAmount: 1400000, status: 'achieved', monthlyNeeded: null })]} />);
    const meters = screen.getAllByRole('meter');
    expect(meters.map((m) => m.getAttribute('aria-valuenow'))).toEqual(['25', '100']);
    expect(screen.getByText('Achieved')).toBeInTheDocument();
    expect(screen.getByText('140%')).toBeInTheDocument();
    expect(screen.getByText('₹3,440/mo')).toBeInTheDocument();
  });
});

describe('goal status', () => {
  it('shows Behind with the shortfall and an expected-by-now marker', () => {
    render(<GoalsChart goals={[g({ status: 'behind', expectedPct: 40, expectedAmount: 400000, shortfall: 150000 })]} />);
    expect(screen.getByText('Behind')).toBeInTheDocument();
    expect(screen.getByText(/₹1,50,000 behind plan \(expected 40% by now\)/)).toBeInTheDocument();
    expect(screen.getByTestId('expected-marker')).toHaveStyle({ left: '40%' });
  });

  it('shows On track ahead of plan, and no marker for achieved goals', () => {
    const { unmount } = render(<GoalsChart goals={[g({})]} />);
    expect(screen.getByText('On track')).toBeInTheDocument();
    expect(screen.getByText('₹10,000 ahead of plan')).toBeInTheDocument();
    unmount();
    render(<GoalsChart goals={[g({ status: 'achieved', progressPct: 100, currentAmount: 1000000, monthlyNeeded: null })]} />);
    expect(screen.queryByTestId('expected-marker')).not.toBeInTheDocument();
    expect(screen.getByText(/Close it on the Goals page/)).toBeInTheDocument();
  });
});

describe('<GoalsPage> on/off switch', () => {
  it('switches a goal off and calls the API', async () => {
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { MemoryRouter } = await import('react-router-dom');
    const { GoalsPage } = await import('@/pages/GoalsPage');
    const goalsBody = { dataSource: 'indmoney', asOf: null, basis: '', overlappingAssetTypes: [], availableAssetTypes: [], availableHoldings: [], goals: [g({})] };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        goalsBody.goals = [g({ enabled: false, status: 'paused', monthlyNeeded: null })];
        return new Response(JSON.stringify(goalsBody.goals[0]), { status: 200 });
      }
      return new Response(JSON.stringify(goalsBody), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><GoalsPage /></MemoryRouter>
      </QueryClientProvider>,
    );
    const sw = await screen.findByRole('switch', { name: 'Switch off Retirement' });
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await user.click(sw);
    expect(fetchMock).toHaveBeenCalledWith('/api/goals/1/enabled', expect.objectContaining({ method: 'PATCH', body: '{"enabled":false}' }));
    expect(await screen.findByRole('switch', { name: 'Switch on Retirement' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getAllByText('Paused').length).toBeGreaterThan(0);
    expect(screen.getByText(/isn't shown on the Dashboard/)).toBeInTheDocument();
  });
});

describe('<DashboardPage> goals card', () => {
  it('shows only goals that are switched on and not closed', async () => {
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { MemoryRouter } = await import('react-router-dom');
    const { DashboardPage } = await import('@/pages/DashboardPage');
    const bodies: Record<string, unknown> = {
      '/api/dashboard/summary': { available: true, dataSource: 'indmoney', summary: {
        currency: 'INR', holdingsCount: 0, totalCurrentValue: 0, totalInvested: null, totalProfitLoss: null, returnPct: null,
        coverage: { withCurrentValue: 0, withCostBasis: 0, excludedOtherCurrency: 0 }, netWorth: null, liabilities: null } },
      '/api/portfolio/allocation': { available: false, dataSource: 'indmoney', allocation: [], reason: 'none' },
      '/api/portfolio/performance': { available: false, dataSource: 'indmoney', source: '', note: '', points: [], reason: 'none' },
      '/api/portfolio/holdings': { available: true, dataSource: 'indmoney', holdings: [] },
      '/api/goals': { dataSource: 'indmoney', asOf: null, basis: '', overlappingAssetTypes: [], availableAssetTypes: [], goals: [
        g({ id: 1, name: 'Shown goal' }),
        g({ id: 2, name: 'Paused goal', enabled: false, status: 'paused' }),
        g({ id: 3, name: 'Closed goal', status: 'closed', closedAt: '2026-10-24T00:00:00Z' }),
      ] },
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(bodies[url] ?? {}), { status: 200 })));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><DashboardPage /></MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Shown goal')).toBeInTheDocument();
    expect(screen.queryByText('Paused goal')).not.toBeInTheDocument();
    expect(screen.queryByText('Closed goal')).not.toBeInTheDocument();
    expect(screen.getByText('1 goal switched off')).toBeInTheDocument();
  });
});

describe('<GoalForm> holding picker', () => {
  it('searches holdings, tags one, and counts it once', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <GoalForm
        available={[{ assetType: 'Mutual Funds', currentValue: 300000 }]}
        availableHoldings={[
          { key: 'elss', name: 'HDFC ELSS Tax Saver', assetType: 'Mutual Funds', broker: null, currentValue: 261016 },
          { key: 'hyb', name: 'ICICI Hybrid', assetType: 'Mutual Funds', broker: null, currentValue: 38984 },
        ]}
        onSubmit={onSubmit}
        onCancel={() => {}}
      />,
    );
    await user.type(screen.getByPlaceholderText('e.g. Retirement'), 'BMW M340i');
    await user.type(screen.getByPlaceholderText('e.g. 50,00,000'), '80,00,000');
    await user.type(screen.getByLabelText(/^Target date/), '2030-10-31');
    await user.type(screen.getByLabelText('Search holdings to add'), 'elss');
    await user.click(screen.getByRole('option', { name: /HDFC ELSS Tax Saver/ }));
    expect(screen.getByRole('button', { name: 'Remove HDFC ELSS Tax Saver' })).toBeInTheDocument();
    expect(screen.getByText('₹2,61,016', { selector: 'span.font-semibold' })).toBeInTheDocument();
    // Also ticking the whole asset type must not double count the tagged fund.
    await user.click(screen.getByRole('checkbox', { name: /Mutual Funds/ }));
    expect(screen.getByText('₹3,00,000', { selector: 'span.font-semibold' })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Mutual Funds/ }));
    await user.click(screen.getByRole('button', { name: 'Add goal' }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'BMW M340i', targetAmount: 8000000, targetDate: '2030-10-31', assetTypes: [],
      holdings: [{ key: 'elss', name: 'HDFC ELSS Tax Saver', assetType: 'Mutual Funds' }],
    });
  });
});

describe('<GoalsPage> edit placement', () => {
  it('opens the edit form directly below the goal being edited', async () => {
    const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
    const { MemoryRouter } = await import('react-router-dom');
    const { GoalsPage } = await import('@/pages/GoalsPage');
    const body = {
      dataSource: 'indmoney', asOf: null, basis: '', overlappingAssetTypes: [], availableAssetTypes: [], availableHoldings: [],
      goals: [g({ id: 1, name: 'First goal' }), g({ id: 2, name: 'Second goal' }), g({ id: 3, name: 'Third goal' })],
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })));
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter><GoalsPage /></MemoryRouter>
      </QueryClientProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Edit Second goal' }));
    const heading = screen.getByText('Edit “Second goal”');
    const order = (el: Element, other: Element) => el.compareDocumentPosition(other);
    // form comes after the second card and before the third
    expect(order(screen.getByText('Second goal', { selector: 'h3' }), heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order(heading, screen.getByText('Third goal', { selector: 'h3' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. Retirement')).toHaveValue('Second goal');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add goal/ })).not.toBeInTheDocument();
  });
});

describe('pctLabel', () => {
  it('never shows non-zero progress as 0%', async () => {
    const { pctLabel } = await import('@/components/GoalProgress');
    expect([pctLabel(0), pctLabel(0.07), pctLabel(46.92), pctLabel(140), pctLabel(null)]).toEqual(['0%', '<0.1%', '46.9%', '140%', '—']);
  });
});
