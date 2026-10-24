import { fitDomain, fullRange, selection, zoomIn, zoomOut } from '@/lib/zoom';

describe('chart zoom', () => {
  it('zooms in around the centre and stops at two points', () => {
    let r = fullRange(8);
    expect(r).toEqual({ start: 0, end: 7 });
    r = zoomIn(r, 8);
    expect(r.end - r.start + 1).toBe(4);
    r = zoomIn(zoomIn(r, 8), 8);
    expect(r.end - r.start + 1).toBe(2);
    expect(zoomIn(r, 8)).toEqual(r);
  });

  it('zooms out back to the full range without going past the edges', () => {
    const r = zoomOut({ start: 6, end: 7 }, 8);
    expect(r).toEqual({ start: 4, end: 7 });
    expect(zoomOut(zoomOut(r, 8), 8)).toEqual({ start: 0, end: 7 });
  });

  it('turns a drag in either direction into a range', () => {
    expect(selection(5, 2)).toEqual({ start: 2, end: 5 });
    expect(selection(3, 3)).toBeNull();
  });

  it('fits the axis to the visible values with headroom', () => {
    const [lo, hi] = fitDomain([82700000, 82712317, 82686380])!;
    expect(lo).toBeLessThan(82686380);
    expect(lo).toBeGreaterThan(82600000);
    expect(hi).toBeGreaterThan(82712317);
    expect(fitDomain([null, undefined])).toBeNull();
    const [a, b] = fitDomain([100, 100])!;
    expect(a).toBeLessThan(100);
    expect(b).toBeGreaterThan(100);
  });
});

describe('<PerformanceLine> zoom controls', () => {
  it('zooms in, out and resets, updating the visible range', async () => {
    const { render, screen } = await import('@testing-library/react');
    const userEvent = (await import('@testing-library/user-event')).default;
    const { PerformanceLine } = await import('@/components/charts');
    const user = userEvent.setup();
    const points = Array.from({ length: 8 }, (_, i) => ({
      capturedAt: new Date(Date.UTC(2026, 9, 24, 4, i * 10)).toISOString(),
      totalCurrentValue: 82700000 + i * 1000, totalInvested: 2590000, totalProfitLoss: null,
    }));
    render(<PerformanceLine points={points} />);
    expect(screen.getByText(/Showing 8 of 8 syncs/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText(/Showing 4 of 8 syncs/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByText(/Showing 2 of 8 syncs/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(screen.getByText(/Showing 4 of 8 syncs/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset zoom' }));
    expect(screen.getByText(/Showing 8 of 8 syncs/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Axis: fit' }));
    expect(screen.getByRole('button', { name: 'Axis: from ₹0' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: /Invested/ }));
    expect(screen.getByRole('button', { name: /Invested/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
