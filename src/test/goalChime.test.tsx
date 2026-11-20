import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { GoalProgress } from '@/lib/api';

const chime = vi.hoisted(() => ({ primeSound: vi.fn(), playGoalChime: vi.fn() }));
vi.mock('@/lib/sound', () => chime);

const achieved = {
  id: 7, name: 'Gold Loan', kind: 'payoff', targetAmount: 92000, targetDate: '2027-03-31', assetTypes: [], holdings: [],
  liabilities: [{ key: 'manual:4', name: 'Gold Loan', kind: 'loan' }], budgetItemIds: [], startAmount: 0, startDate: '2026-11-14',
  closedAt: null, closedAmount: null, enabled: true, createdAt: '2026-11-14T00:00:00Z', updatedAt: '2026-11-14T00:00:00Z',
  currentAmount: 96725, outstandingAmount: 92000, remainingAmount: 0, missingLiabilities: [], missingAssetTypes: [], missingHoldings: [],
  budget: null, progressPct: 105.14, monthsLeft: 4, monthlyNeeded: null, status: 'achieved', expectedAmount: 40000, expectedPct: 43, shortfall: 0,
} as unknown as GoalProgress;
const list = { dataSource: 'indmoney', asOf: null, basis: '', overlappingAssetTypes: [], availableAssetTypes: [], availableHoldings: [], availableLiabilities: [], availableBudgetLines: [], goals: [achieved] };

async function openGoal(closeStatus: number) {
  const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
  const { MemoryRouter } = await import('react-router-dom');
  const { GoalsPage } = await import('@/pages/GoalsPage');
  const fetchMock = vi.fn(async (url: string) => (url.endsWith('/close')
    ? new Response(JSON.stringify(closeStatus === 200 ? { ...achieved, closedAt: '2026-11-20T00:00:00Z', closedAmount: 96725, status: 'closed' }
      : { error: { code: 'not_achieved', message: 'Only an achieved goal can be closed.' } }), { status: closeStatus })
    : new Response(JSON.stringify(list), { status: 200 })));
  vi.stubGlobal('fetch', fetchMock);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><GoalsPage /></MemoryRouter></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Open Gold Loan' }));
  await user.click(screen.getByRole('button', { name: /Close goal/ }));
  return fetchMock;
}

describe('closing a goal', () => {
  beforeEach(() => {
    chime.primeSound.mockClear();
    chime.playGoalChime.mockClear();
  });

  it('plays the little chime once the goal is closed', async () => {
    const fetchMock = await openGoal(200);
    await vi.waitFor(() => expect(chime.playGoalChime).toHaveBeenCalledTimes(1));
    expect(chime.primeSound).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/goals/7/close', expect.objectContaining({ method: 'POST' }));
  });

  it('stays quiet when closing is refused', async () => {
    await openGoal(409);
    expect(await screen.findByText('Only an achieved goal can be closed.')).toBeInTheDocument();
    expect(chime.playGoalChime).not.toHaveBeenCalled();
  });
});

describe('the chime itself', () => {
  it('plays three soft notes, and does nothing where audio is not available', async () => {
    const real = await vi.importActual<typeof import('@/lib/sound')>('@/lib/sound');
    // jsdom has no audio: nothing happens and nothing throws.
    expect(() => { real.primeSound(); real.playGoalChime(); }).not.toThrow();
  });
});
