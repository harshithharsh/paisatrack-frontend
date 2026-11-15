import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expiryState, RewardsSection } from '@/components/budget/RewardsSection';
import type { RewardProgram } from '@/lib/api';

const accor: RewardProgram = {
  id: 1, name: 'Accor ALL', points: 9853, value: 16939, expiresOn: '2027-10-30', updatedAt: '',
  history: [{ id: 1, date: '2026-11-07', points: 9853, note: 'Starting balance' }],
};

function renderSection(programs: RewardProgram[] = [accor], managing = false) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(JSON.stringify(init?.method === 'POST' ? accor : { programs }), { status: init?.method === 'POST' ? 201 : 200 }));
  vi.stubGlobal('fetch', fetchMock);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RewardsSection managing={managing} /></QueryClientProvider>);
  return fetchMock;
}

describe('expiryState', () => {
  it('is quiet far out, amber within 90 days, red within 30 and once expired', () => {
    expect(expiryState('2027-10-30', '2026-11-07')).toMatchObject({ tone: 'ok', text: 'expires 30 Oct 2027' });
    expect(expiryState('2027-10-30', '2027-08-15')).toMatchObject({ tone: 'warning', text: 'expires in 76 days' });
    expect(expiryState('2027-10-30', '2027-10-20')).toMatchObject({ tone: 'danger', text: 'expires in 10 days' });
    expect(expiryState('2027-10-30', '2027-11-02')).toMatchObject({ tone: 'danger', text: 'expired 30 Oct 2027' });
    expect(expiryState(null)).toBeNull();
  });
});

describe('<RewardsSection>', () => {
  it('shows each program with points, value and expiry, kept out of the totals', async () => {
    renderSection();
    expect(await screen.findByText('Accor ALL')).toBeInTheDocument();
    expect(screen.getByText(/9,853 points/)).toHaveTextContent('expires 30 Oct 2027');
    expect(screen.getByLabelText('Value of Accor ALL')).toHaveValue('₹16,939');
    expect(screen.getByText('≈ ₹16,939')).toBeInTheDocument();
  });

  it('adds earned points with the new total and value, and records them', async () => {
    const fetchMock = renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Add or use points on Accor ALL' }));
    const form = screen.getByRole('form', { name: 'Add points to Accor ALL' });
    fireEvent.change(within(form).getByLabelText(/^Points earned/), { target: { value: '1,200' } });
    fireEvent.change(within(form).getByLabelText(/^What for/), { target: { value: 'Novotel stay' } });
    fireEvent.change(within(form).getByLabelText(/^New expiry/), { target: { value: '2027-11-08' } });
    expect(within(form).getByText(/New total/)).toHaveTextContent('11,053 points ≈ ₹19,002 at ₹1.72 / point');
    expect(screen.getByRole('list', { name: 'Accor ALL history' })).toHaveTextContent('Starting balance');
    fireEvent.click(within(form).getByRole('button', { name: 'Add points' }));
    await waitFor(() => {
      const post = fetchMock.mock.calls.find(([url, init]) => url === '/api/rewards/1/entries' && init?.method === 'POST');
      expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ points: 1200, note: 'Novotel stay', expiresOn: '2027-11-08' });
    });
  });

  it('records used points as negative and refuses more than the balance', async () => {
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Add or use points on Accor ALL' }));
    const form = screen.getByRole('form', { name: 'Add points to Accor ALL' });
    fireEvent.click(within(form).getByRole('button', { name: 'Used' }));
    expect(within(form).queryByLabelText(/^New expiry/)).not.toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText(/^Points used/), { target: { value: '20000' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Use points' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Accor ALL only has 9,853 points');
  });

  it('adds a new program', async () => {
    const fetchMock = renderSection([]);
    fireEvent.click(await screen.findByRole('button', { name: 'Add reward program' }));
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
