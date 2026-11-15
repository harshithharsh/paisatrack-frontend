import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { Holding } from '@/lib/api';
import { HoldingsPage } from '@/pages/HoldingsPage';
import { InvestmentsPage } from '@/pages/InvestmentsPage';

const h = (id: string, assetName: string, assetType: string, invested: number | null, current: number, extra: Partial<Holding> = {}): Holding => ({
  id, assetName, assetType, symbol: null, broker: null, currency: 'INR', currencyAssumed: false, quantity: 1,
  investedAmount: invested, currentValue: current,
  profitLoss: invested === null ? null : current - invested,
  returnPct: invested ? ((current - invested) / invested) * 100 : null,
  ...extra,
});

const holdings: Holding[] = [
  h('a', 'HDFC ELSS', 'Mutual Funds', 1000, 1200),
  h('b', 'Index Fund', 'Mutual Funds', 1000, 1500),
  h('c', 'Shop', 'Real Estate', 100000, 400000),
  h('manual-7', 'Seiko Pepsi', 'Watches', 19000, 38000, { source: 'manual', broker: 'Manual' }),
  h('d', 'Old coin', 'Crypto', null, 0, { broker: 'INDmoney' }),
];
const manual = [{ id: 7, name: 'Seiko Pepsi', assetType: 'Watches', quantity: 1, investedAmount: 19000, currentValue: 38000, createdAt: '', updatedAt: '' }];

function renderPage(ui: React.ReactNode) {
  localStorage.clear();
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.endsWith('/portfolio/holdings')) return new Response(JSON.stringify({ available: true, dataSource: 'indmoney', asOf: null, holdings }));
    if (url.endsWith('/investments/manual')) return new Response(JSON.stringify({ investments: manual }));
    return new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>);
  return fetchMock;
}

describe('<InvestmentsPage>', () => {
  it('shows a tile per asset class, largest first, with totals above', async () => {
    renderPage(<InvestmentsPage />);
    const list = await screen.findByRole('list', { name: 'Asset classes' });
    const tiles = within(list).getAllByRole('listitem');
    expect(tiles.map((t) => within(t).getByRole('button', { name: /^Open / }).textContent)).toEqual(['Real Estate', 'Watches', 'Mutual Funds', 'Crypto']);
    expect(within(tiles[2]).getByText(/2 holdings/)).toBeInTheDocument();
    expect(within(tiles[2]).getByText('+35.00%')).toBeInTheDocument();
    expect(screen.getByText('Total holdings value').parentElement).toHaveTextContent('₹4,40,700');
    // No more separate manual table or plain asset-class table.
    expect(screen.queryByText('Manual investments')).not.toBeInTheDocument();
  });

  it('opens a class in place with its holdings, best return first, and goes back', async () => {
    const user = userEvent.setup();
    renderPage(<InvestmentsPage />);
    await user.click(await screen.findByRole('button', { name: 'Open Mutual Funds' }));
    const table = screen.getByRole('table', { name: 'Mutual Funds holdings' });
    const names = within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0].textContent);
    expect(names).toEqual(['Index Fund', 'HDFC ELSS']);
    await user.click(screen.getByRole('button', { name: /Back to asset classes/ }));
    expect(screen.getByRole('list', { name: 'Asset classes' })).toBeInTheDocument();
  });

  it('adds to a class with its type filled in, and the Financial switch hides physical assets', async () => {
    const user = userEvent.setup();
    renderPage(<InvestmentsPage />);
    await user.click(await screen.findByRole('button', { name: 'Add investment to Mutual Funds' }));
    const dialog = screen.getByRole('dialog', { name: 'Add to Mutual Funds' });
    expect(within(dialog).getByPlaceholderText('e.g. Fixed Deposits')).toHaveValue('Mutual Funds');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('switch', { name: /Financial assets only/ }));
    const tiles = within(screen.getByRole('list', { name: 'Asset classes' })).getAllByRole('listitem');
    expect(tiles).toHaveLength(2);
    expect(screen.getByText('Total holdings value').parentElement).toHaveTextContent('₹2,700');
  });

  it('opens a class from the allocation legend', async () => {
    const user = userEvent.setup();
    renderPage(<InvestmentsPage />);
    const legend = await screen.findByRole('list', { name: 'Allocation by asset type' });
    await user.click(within(legend).getByRole('button', { name: 'Watches' }));
    expect(screen.getByRole('table', { name: 'Watches holdings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Seiko Pepsi' })).toBeInTheDocument();
  });
});

describe('renaming an asset class', () => {
  it('renames from the tile, and says when the new name merges two classes', async () => {
    const user = userEvent.setup();
    const fetchMock = renderPage(<InvestmentsPage />);
    await user.click(await screen.findByRole('button', { name: 'Rename Watches' }));
    const dialog = screen.getByRole('dialog', { name: 'Rename Watches' });
    const field = within(dialog).getByRole('combobox', { name: 'Asset class name' });
    await user.clear(field);
    await user.type(field, 'Mutual Funds');
    expect(within(dialog).getByText('Watches will be merged into Mutual Funds.')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, 'Collectibles');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
    const call = fetchMock.mock.calls.find((c) => c[0] === '/api/portfolio/asset-types/rename');
    expect(JSON.parse(String(call![1]!.body))).toEqual({ from: 'Watches', to: 'Collectibles' });
  });
});

describe('deleting an empty asset class', () => {
  it('offers Delete only on a class worth ₹0, and hides its synced holdings after a confirm', async () => {
    const user = userEvent.setup();
    const fetchMock = renderPage(<InvestmentsPage />);
    await screen.findByRole('list', { name: 'Asset classes' });
    expect(screen.queryByRole('button', { name: 'Delete Mutual Funds' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete Crypto' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete Crypto?' });
    expect(within(dialog).getByText(/Old coin/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    const hide = fetchMock.mock.calls.find((c) => c[0] === '/api/portfolio/hidden');
    expect(JSON.parse(String(hide![1]!.body))).toEqual({ name: 'Old coin', broker: 'INDmoney' });
  });
});

describe('editing and deleting holdings', () => {
  it('has Add investment, and edit + delete on every row', async () => {
    const user = userEvent.setup();
    renderPage(<HoldingsPage />);
    await screen.findByText('Seiko Pepsi');
    for (const name of ['Seiko Pepsi', 'HDFC ELSS']) {
      expect(screen.getByRole('button', { name: `Edit ${name}` })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: `Delete ${name}` })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: 'Edit Seiko Pepsi' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit “Seiko Pepsi”' });
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getByRole('button', { name: 'Add investment' }));
    expect(screen.getByRole('dialog', { name: 'Add investment' })).toBeInTheDocument();
  });

  it('editing a synced holding saves it as your own entry and hides the synced copy', async () => {
    const user = userEvent.setup();
    const fetchMock = renderPage(<HoldingsPage />);
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/portfolio/holdings')) return new Response(JSON.stringify({ available: true, dataSource: 'indmoney', asOf: null, holdings }));
      if (url.endsWith('/investments/manual') && init?.method === 'POST') return new Response(JSON.stringify({ id: 9, ...JSON.parse(String(init.body)) }), { status: 201 });
      if (url.endsWith('/portfolio/hidden')) return new Response(JSON.stringify({ hidden: [JSON.parse(String(init!.body))] }));
      return new Response(JSON.stringify({ investments: manual }));
    });
    await user.click(await screen.findByRole('button', { name: 'Edit HDFC ELSS' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit “HDFC ELSS”' });
    expect(within(dialog).getByText(/From INDmoney/)).toBeInTheDocument();
    const current = within(dialog).getByPlaceholderText('e.g. 1,07,500');
    expect(current).toHaveValue('1,200');
    await user.clear(current);
    await user.type(current, '1,350');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    const calls = fetchMock.mock.calls.filter((c) => c[1]?.method === 'POST');
    expect(JSON.parse(String(calls[0][1]!.body))).toMatchObject({ name: 'HDFC ELSS', assetType: 'Mutual Funds', investedAmount: 1000, currentValue: 1350 });
    expect(calls[1][0]).toBe('/api/portfolio/hidden');
    expect(JSON.parse(String(calls[1][1]!.body))).toEqual({ name: 'HDFC ELSS', broker: null });
  });

  it('deleting asks first: your own entry is deleted, a synced one is left out', async () => {
    const user = userEvent.setup();
    const fetchMock = renderPage(<HoldingsPage />);
    await user.click(await screen.findByRole('button', { name: 'Delete HDFC ELSS' }));
    let dialog = screen.getByRole('dialog', { name: 'Delete “HDFC ELSS”?' });
    expect(within(dialog).getByText(/stays in INDmoney/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(fetchMock.mock.calls.some((c) => c[0] === '/api/portfolio/hidden')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Delete Seiko Pepsi' }));
    dialog = screen.getByRole('dialog', { name: 'Delete “Seiko Pepsi”?' });
    expect(within(dialog).getByText(/for good/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/investments/manual/7', expect.objectContaining({ method: 'DELETE' }));
  });
});
