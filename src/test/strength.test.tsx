import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { BriefCard } from '@/components/BriefCard';
import type { Strength } from '@/lib/api';

const strength = (score: number): Strength => ({
  score, band: score >= 80 ? 'strong' : 'good', month: '2026-12', previous: 68, previousMonth: '2026-11',
  parts: [
    { key: 'savings', label: 'Savings rate', weight: 20, points: 10, share: 0.5, value: '15% of income kept', note: 'Last 3 months · full marks at 30%' },
    { key: 'cushion', label: 'Emergency cushion', weight: 20, points: 20, share: 1, value: '7.1 months of expenses', note: 'Cash and bank · full marks at 6 months' },
    { key: 'debt', label: 'Debt load', weight: 20, points: 16, share: 0.8, value: '20% of what you own', note: '' },
    { key: 'cards', label: 'Card dues', weight: 10, points: 10, share: 1, value: 'Nothing owed on cards', note: '' },
    { key: 'bills', label: 'Bills on time', weight: 10, points: 10, share: 1, value: '2 of 2 paid on time', note: '' },
    { key: 'growth', label: 'Investment growth', weight: 10, points: null, share: null, value: 'Not enough history', note: '' },
    { key: 'goals', label: 'Goals on track', weight: 10, points: 5, share: 0.5, value: '1 of 2 on track', note: '' },
  ],
});

function renderCard() {
  let calls = 0;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/strength') return new Response(JSON.stringify(strength(calls++ ? 74 : 72)), { status: 200 });
    if (url === '/api/assistant/brief' && init?.method === 'POST') {
      return new Response(JSON.stringify({ error: { code: 'no_api_key', message: 'Rupa isn’t set up yet.' } }), { status: 409 });
    }
    return new Response(JSON.stringify({ brief: null }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  // No animation in tests: the number shows straight away.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><BriefCard /></QueryClientProvider>);
  return fetchMock;
}

describe('Strength score in Rupa’s brief', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows the score in a ring with its band and the change since last month', async () => {
    renderCard();
    const ring = await screen.findByRole('button', { name: /Financial strength 72 out of 100, Good/ });
    expect(within(ring).getByText('72')).toBeInTheDocument();
    expect(within(ring).getByText('↑ 4 vs last month')).toBeInTheDocument();
  });

  it('opens the seven parts as rows', async () => {
    renderCard();
    fireEvent.click(await screen.findByRole('button', { name: /Financial strength/ }));
    const dialog = screen.getByRole('dialog', { name: 'Financial strength score' });
    const rows = within(dialog).getByRole('region', { name: 'Breakdown' });
    expect(within(rows).getAllByRole('listitem')).toHaveLength(7);
    expect(within(dialog).getByText('7.1 months of expenses')).toBeInTheDocument();
    expect(within(dialog).getByText('Not enough history')).toBeInTheDocument();
    // The two parts with the most points still to gain, largest first.
    const lifts = within(dialog).getByText('What would lift it most').closest('section')!;
    expect(within(lifts).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Savings rate.*\+10 pts$/), expect.stringMatching(/^Goals on track.*\+5 pts$/),
    ]);
  });

  it('works the score out again on Update, even when Rupa isn’t set up', async () => {
    const fetchMock = renderCard();
    await screen.findByRole('button', { name: /Financial strength 72/ });
    fireEvent.click(screen.getByRole('button', { name: /Write brief/ }));
    expect(await screen.findByRole('button', { name: /Financial strength 74/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Rupa isn’t set up yet.'));
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/strength')).toHaveLength(2);
  });
});
