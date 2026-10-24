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

describe('header and navigation bar', () => {
  it('shows the brand in the header and every page in the nav bar below it', () => {
    renderLayout();
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'PaisaTrack home' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(header.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Dashboard', 'Investments', 'Holdings', 'Liabilities', 'Goals', 'Data Connections',
    ]);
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
