import { monthlyRate, project, valueAfterMonths } from '@/lib/projection';

describe('projection', () => {
  it('compounds 12 monthly steps to exactly the annual rate', () => {
    expect(Math.pow(1 + monthlyRate(8), 12) - 1).toBeCloseTo(0.08, 12);
    expect(valueAfterMonths(100000, 8, 0, 12)).toBeCloseTo(108000, 6);
    expect(valueAfterMonths(100000, 8, 0, 120)).toBeCloseTo(100000 * Math.pow(1.08, 10), 4);
  });

  it('adds monthly investments as an annuity, and plainly at 0%', () => {
    expect(valueAfterMonths(0, 0, 1000, 24)).toBe(24000);
    const i = monthlyRate(12);
    expect(valueAfterMonths(0, 12, 1000, 12)).toBeCloseTo(1000 * ((Math.pow(1 + i, 12) - 1) / i), 6);
    expect(valueAfterMonths(0, 12, 1000, 12)).toBeGreaterThan(12000);
  });

  it('returns yearly points with what was put in', () => {
    const pts = project({ start: 1000, annualRatePct: 10, monthly: 100, years: 2 });
    expect(pts.map((p) => p.year)).toEqual([0, 1, 2]);
    expect(pts[0]).toEqual({ year: 0, value: 1000, contributed: 1000 });
    expect(pts[2].contributed).toBe(1000 + 100 * 24);
    expect(pts[2].value).toBeGreaterThan(pts[2].contributed);
  });
});

describe('<ProjectionPanel>', () => {
  it('projects financial assets by default, reacts to inputs, and rejects bad rates', async () => {
    const { render, screen, within } = await import('@testing-library/react');
    const userEvent = (await import('@testing-library/user-event')).default;
    const { ProjectionPanel } = await import('@/components/PortfolioValueCard');
    localStorage.clear();
    const user = userEvent.setup();
    render(
      <ProjectionPanel
        allocation={[
          { assetType: 'Real Estate', currentValue: 900000, percentage: 90, holdingsCount: 1 },
          { assetType: 'Mutual Funds', currentValue: 100000, percentage: 10, holdingsCount: 2 },
        ]}
      />,
    );
    const tiles = () => within(screen.getByRole('list', { name: 'Projected value' })).getAllByRole('listitem');
    // 1,00,000 at 8% → 1,08,000 after 1 year; 2,15,892 after 10 years
    expect(within(tiles()[0]).getByText('₹1,08,000')).toBeInTheDocument();
    expect(within(tiles()[3]).getByText('₹2,15,892')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /All assets/ }));
    expect(within(tiles()[0]).getByText('₹10,80,000')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Financial assets/ }));
    await user.click(screen.getByRole('button', { name: '12%' }));
    expect(within(tiles()[0]).getByText('₹1,12,000')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Add every month (₹)'), '1,000');
    expect(within(tiles()[0]).getByText(/on ₹1,12,000 put in/)).toBeInTheDocument();

    const rate = screen.getByLabelText('Expected return per year');
    await user.clear(rate);
    await user.type(rate, '45');
    expect(screen.getByRole('alert')).toHaveTextContent('between −20% and 30%');
  });
});
