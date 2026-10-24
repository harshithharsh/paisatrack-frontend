import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AllocationDonut, sharesOf } from '@/components/AllocationDonut';
import { assignColors, OTHER } from '@/lib/allocationColors';
import { formatShare } from '@/lib/format';

const slices = [
  { assetType: 'Real Estate', currentValue: 9000, percentage: 90, holdingsCount: 1 },
  { assetType: 'Gold', currentValue: 700, percentage: 7, holdingsCount: 1 },
  { assetType: 'Mutual Funds', currentValue: 600, percentage: 6, holdingsCount: 4 },
  { assetType: 'Vehicles', currentValue: 200, percentage: 2, holdingsCount: 2 },
  { assetType: 'Indian Stocks', currentValue: 199.9, percentage: 2, holdingsCount: 43 },
  { assetType: 'EPF', currentValue: 150, percentage: 1, holdingsCount: 1 },
  { assetType: 'NPS', currentValue: 100, percentage: 1, holdingsCount: 1 },
  { assetType: 'US Stocks', currentValue: 0.1, percentage: 0, holdingsCount: 3 },
];

describe('formatShare', () => {
  it('never shows a non-zero share as 0.00%', () => {
    expect([formatShare(0), formatShare(0.001), formatShare(12.345)]).toEqual(['0%', '<0.01%', '12.35%']);
  });
});

describe('sharesOf', () => {
  it('recomputes shares when physical assets are excluded', () => {
    const fin = sharesOf(slices, true);
    expect(fin.map((r) => r.assetType)).not.toContain('Real Estate');
    expect(fin.reduce((a, r) => a + r.share, 0)).toBeCloseTo(100, 6);
  });
});

describe('assignColors', () => {
  it('gives each entity one colour and keeps neighbours distinguishable in every ring', () => {
    const rings = [['A', 'B', 'C', 'D', OTHER], ['B', 'C', 'E', 'F', OTHER]];
    const colors = assignColors(rings)!;
    expect(new Set(colors.values()).size).toBe(colors.size);
    // orange (#eb6834) and yellow (#eda100) fail the normal-vision floor, so they must never touch
    for (const r of rings) {
      r.forEach((e, i) => {
        const pair = [colors.get(e), colors.get(r[(i + 1) % r.length])].sort().join();
        expect(pair).not.toBe(['#eb6834', '#eda100'].sort().join());
      });
    }
  });
  it('folds more slices into Other when the two views need more than 8 colours', () => {
    const many = [...slices, { assetType: 'PPF', currentValue: 0.05, percentage: 0, holdingsCount: 1 }];
    render(<AllocationDonut data={many} />);
    const items = within(screen.getByRole('list', { name: 'Allocation by asset type' })).getAllByRole('listitem');
    expect(items.length).toBeLessThan(7);
    expect(screen.getByRole('button', { name: /Other/ })).toBeInTheDocument();
  });

  it('returns null when there are more entities than hues', () => {
    expect(assignColors([['1', '2', '3', '4', '5', '6', '7', '8', '9']])).toBeNull();
  });
});

describe('<AllocationDonut>', () => {
  it('shows top slices plus Other, expands Other, and keeps colours when filtering', async () => {
    const user = userEvent.setup();
    render(<AllocationDonut data={slices} />);
    const rows = () => within(screen.getByRole('list', { name: 'Allocation by asset type' })).getAllByRole('listitem');
    expect(rows()).toHaveLength(7); // 6 + Other
    const other = screen.getByRole('button', { name: /Other \(2 types\)/ });
    expect(screen.queryByText('US Stocks')).not.toBeInTheDocument();
    await user.click(other);
    expect(screen.getByText('US Stocks')).toBeInTheDocument();
    expect(screen.getAllByText('<0.01%').length).toBeGreaterThan(0);

    const swatch = (name: string) => (screen.getByText(name).closest('li')!.querySelector('.rounded-full') as HTMLElement).style.background;
    const goldBefore = swatch('Gold');
    await user.click(screen.getByRole('switch', { name: /Financial assets only/ }));
    expect(screen.queryByText('Real Estate')).not.toBeInTheDocument();
    expect(swatch('Gold')).toBe(goldBefore);
  });
});
