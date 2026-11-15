import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UpstoxCard } from '@/components/UpstoxCard';

function renderWith(status: unknown, once?: { body: unknown; status?: number }) {
  const fetchMock = vi.fn(async (url: string) =>
    url.endsWith('/sync-once')
      ? new Response(JSON.stringify(once?.body), { status: once?.status ?? 200 })
      : new Response(JSON.stringify(status), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UpstoxCard />
    </QueryClientProvider>,
  );
  return fetchMock;
}
const base = { provider: 'Upstox', endpoint: 'GET /v2/portfolio/long-term-holdings' };

describe('<UpstoxCard>', () => {
  it('shows setup steps when no token is configured and disables Sync once', async () => {
    renderWith({ ...base, configured: false, tokenExpiresAt: null, status: 'not_configured', snapshot: null, lastSync: null });
    expect(await screen.findByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText(/Generate Token/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sync once/ })).toBeDisabled();
  });

  it('syncs once and stores the holdings', async () => {
    const user = userEvent.setup();
    const fetchMock = renderWith(
      { ...base, configured: true, tokenExpiresAt: '2027-10-24T00:00:00.000Z', status: 'configured', snapshot: null, lastSync: null },
      { body: { ok: true, holdings: 3, fetchedAt: '2026-11-14T10:00:00Z', refreshed: true } },
    );
    expect(await screen.findByText('Token set · not synced yet')).toBeInTheDocument();
    expect(screen.getByText('24 Oct 2027')).toBeInTheDocument();
    expect(screen.getByText('Never')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sync once/ }));
    expect(await screen.findByText('Stored 3 Upstox holdings')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/connections/upstox/sync-once', expect.objectContaining({ method: 'POST' }));
  });

  it('shows the stored copy, and explains the IP whitelist when Upstox refuses', async () => {
    const user = userEvent.setup();
    renderWith(
      { ...base, configured: true, tokenExpiresAt: '2027-10-24T00:00:00.000Z', status: 'synced',
        snapshot: { fetchedAt: '2026-11-14T10:00:00Z', holdings: 3 },
        lastSync: { at: '2026-11-14T10:01:00Z', status: 'ok', holdings: 3, replaced: 3, error: null } },
      { status: 403, body: { ok: false, error: { code: 'forbidden', message: 'Upstox only accepts portfolio requests from the static IP whitelisted.' } } },
    );
    expect(await screen.findByText('Synced · stored copy in use')).toBeInTheDocument();
    expect(screen.getByText(/· 3 holdings/)).toBeInTheDocument();
    expect(screen.getByText('3 · cost added')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sync again/ }));
    expect(await screen.findByText(/add this network’s IP there/)).toBeInTheDocument();
  });
});
