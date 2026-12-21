import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';

function renderLayout(path = '/') {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 503 })));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Layout>
          <Routes>
            <Route path="*" element={<p>content</p>} />
          </Routes>
        </Layout>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('header and sidebar', () => {
  it('shows the brand in the header and every page as a sidebar icon named by its tooltip', () => {
    renderLayout();
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'PaisaTrack home' })).toBeInTheDocument();
    // The header holds the account menu (Refresh data, Settings, Log out), not a status pill or a Refresh button.
    expect(within(header).getByRole('button', { name: /^Account/ })).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: /Refresh Data/ })).not.toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(header.contains(nav)).toBe(false);
    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('aria-label'))).toEqual([
      'Dashboard', 'Investments', 'Holdings', 'Liabilities', 'Budget', 'Goals', 'Settings',
    ]);
    // The name is in a tooltip that only appears on hover or focus.
    expect(within(nav).getByText('Budget')).toHaveClass('opacity-0');
  });

  it('marks the current page and keeps its name only for screen readers', async () => {
    const user = userEvent.setup();
    renderLayout('/goals');
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Goals' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { level: 1, name: 'Goals' })).toHaveClass('sr-only');
    expect(within(screen.getByRole('banner')).queryByText('Goals')).not.toBeInTheDocument();

    await user.click(within(nav).getByRole('link', { name: 'Holdings' }));
    expect(within(nav).getByRole('link', { name: 'Holdings' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('footer', () => {
  it('shows the brand, version, build time and Powered by Quadpact', () => {
    renderLayout();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} PaisaTrack. All rights reserved.`);
    expect(within(footer).getByText('Version 2.0')).toBeInTheDocument();
    expect(within(footer).getByText(/^Last updated /)).toBeInTheDocument();
    expect(within(footer).getByText('Quadpact').tagName).toBe('STRONG');
  });
});
