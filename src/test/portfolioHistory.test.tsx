import { fireEvent, render, screen } from '@testing-library/react';
import { changeOf, dailyPoints, enabledRanges, PortfolioHistory, rangeStart } from '@/components/PortfolioHistory';
import type { PerformancePoint } from '@/lib/api';

const pt = (at: string, all: number, fin: number, inv: number | null = null): PerformancePoint => ({
  capturedAt: at, totalCurrentValue: all, totalInvested: null, totalProfitLoss: null, financialCurrentValue: fin, financialInvested: inv,
});
const points = [
  pt('2026-10-24T04:00:00Z', 82_700_000, 2_200_000),
  pt('2026-10-24T10:00:00Z', 82_710_000, 2_210_000, 1_800_000),
  pt('2026-11-01T04:00:00Z', 82_740_000, 2_240_000, 1_850_000),
  pt('2026-11-08T04:00:00Z', 82_760_000, 2_280_000, 1_870_000),
];

describe('portfolio history helpers', () => {
  it('keeps the last refresh of each day', () => {
    expect(dailyPoints(points, 'financial').map((d) => [d.day, d.value])).toEqual([
      ['2026-10-24', 2_210_000], ['2026-11-01', 2_240_000], ['2026-11-08', 2_280_000],
    ]);
    expect(dailyPoints(points, 'all')[0].value).toBe(82_710_000);
  });
  it('works out range starts, which ranges add anything, and the change in view', () => {
    expect(rangeStart('1M', '2026-11-08')).toBe('2026-10-08');
    expect(rangeStart('1Y', '2026-11-08')).toBe('2025-11-08');
    expect(rangeStart('Max')).toBeNull();
    const days = dailyPoints(points, 'financial');
    expect([...enabledRanges(days, '2026-11-08')].sort()).toEqual(['1M', 'Max']);
    expect(enabledRanges([{ day: '2026-08-01', value: 1, invested: null }], '2026-11-08').has('6M')).toBe(true);
    expect(changeOf(days)).toEqual({ amount: 70_000, pct: (70_000 / 2_210_000) * 100 });
    expect(changeOf(days.slice(0, 1))).toBeNull();
  });
});

describe('<PortfolioHistory>', () => {
  it('shows financial assets by default with the change in range, and switches to all assets', () => {
    render(<PortfolioHistory points={points} today="2026-11-08" />);
    expect(screen.getByText(/\+3\.2%/)).toHaveTextContent('+3.2%(+₹70.0K) in 1M');
    expect(screen.getByRole('button', { name: '6M' })).toBeDisabled();
    expect(screen.getByRole('img', { name: /financial assets, 1M: from ₹22,10,000 on 24 Oct to ₹22,80,000 on 8 Nov/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All assets' }));
    expect(screen.getByRole('img', { name: /all assets, 1M: from ₹8,27,10,000/ })).toBeInTheDocument();
  });
});
