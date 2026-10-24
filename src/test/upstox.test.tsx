import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UpstoxCard } from '@/components/UpstoxCard';

function renderWith(status: unknown, test?: unknown) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(url.endsWith('/test') ? test : status), { status: 200 })));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <UpstoxCard />
    </QueryClientProvider>,
  );
}

describe('<UpstoxCard>', () => {
  it('shows setup steps when no token is configured and disables the test', async () => {
    renderWith({ provider: 'Upstox', configured: false, tokenExpiresAt: null, status: 'not_configured', lastSync: null, endpoint: 'GET /v2/portfolio/long-term-holdings' });
    expect(await screen.findByText('Not configured')).toBeInTheDocument();
    expect(screen.getByText(/Generate Token/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Test Connection/ })).toBeDisabled();
  });

  it('shows connected status, token expiry and a passing test', async () => {
    const user = userEvent.setup();
    renderWith(
      { provider: 'Upstox', configured: true, tokenExpiresAt: '2027-10-24T00:00:00.000Z', status: 'connected',
        lastSync: { at: '2026-10-24T14:00:00Z', status: 'ok', holdings: 22, replaced: 22, error: null }, endpoint: 'GET /v2/portfolio/long-term-holdings' },
      { ok: true, latencyMs: 120, holdings: 22 },
    );
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('24 Oct 2027')).toBeInTheDocument();
    expect(screen.queryByText(/Generate Token/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Test Connection/ }));
    expect(await screen.findByText(/Upstox OK · 22 holdings/)).toBeInTheDocument();
  });
});
