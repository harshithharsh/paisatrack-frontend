import { formatINR, formatINRCompact, formatPct, trendOf } from '@/lib/format';

describe('format', () => {
  it('formats INR with Indian grouping', () => {
    expect(formatINR(1234567.891)).toBe('₹12,34,567.89');
    expect(formatINR(500, { signed: true })).toBe('+₹500.00');
    expect(formatINR(-500)).toBe('-₹500.00');
  });
  it('shows Unavailable for missing values instead of zero', () => {
    expect(formatINR(null)).toBe('Unavailable');
    expect(formatPct(undefined)).toBe('Unavailable');
    expect(formatINR(NaN)).toBe('Unavailable');
  });
  it('compacts to lakh and crore', () => {
    expect(formatINRCompact(250000)).toBe('₹2.50L');
    expect(formatINRCompact(32000000)).toBe('₹3.20Cr');
  });
  it('classifies trends', () => {
    expect([trendOf(1), trendOf(-1), trendOf(0), trendOf(null)]).toEqual(['gain', 'loss', 'flat', 'none']);
  });
});
