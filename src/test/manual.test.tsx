import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManualInvestmentForm, validateDeposit, validateManual } from '@/components/ManualInvestments';
import { depositValue, formatTerm, isDepositType, maturityPhrase } from '@/lib/deposit';

describe('manual investment form', () => {
  it('validates required fields and optional amounts', () => {
    expect(Object.keys(validateManual({ name: '', assetType: '', quantity: '', invested: '', current: '' })).sort())
      .toEqual(['assetType', 'current', 'name']);
    expect(validateManual({ name: 'FD', assetType: 'Fixed Deposits', quantity: '', invested: '', current: '0' })).toEqual({});
    expect(validateManual({ name: 'FD', assetType: 'X', quantity: 'abc', invested: 'x', current: '10' })).toMatchObject({
      quantity: expect.any(String), invested: expect.any(String),
    });
  });

  it('shows live profit / loss and submits parsed values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ManualInvestmentForm assetTypes={['Gold']} onSubmit={onSubmit} onCancel={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Add investment' }));
    expect(screen.getByText('Give the investment a name')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('e.g. SBI Fixed Deposit'), 'SBI FD');
    await user.type(screen.getByPlaceholderText('e.g. Fixed Deposits'), 'Fixed Deposits');
    await user.type(screen.getByPlaceholderText('e.g. 1,07,500'), '1,07,500');
    await user.type(screen.getByPlaceholderText('e.g. 1,00,000'), '1,00,000');
    expect(screen.getByText('+₹7,500.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add investment' }));
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'SBI FD', assetType: 'Fixed Deposits', quantity: null, investedAmount: 100000, currentValue: 107500, deposit: null,
    });
  });
});

describe('fixed deposit terms', () => {
  it('knows deposit asset types and phrases terms', () => {
    expect(['Fixed Deposits', 'FD', 'Recurring Deposit', 'Bank deposits'].every(isDepositType)).toBe(true);
    expect(['Gold', 'Mutual Funds', 'PPF'].some(isDepositType)).toBe(false);
    expect(formatTerm(365)).toBe('1 yr');
    expect(formatTerm(548)).toBe('1 yr 6 mo');
    expect(formatTerm(45)).toBe('45 days');
    expect(maturityPhrase(0)).toBe('Matures today');
    expect(maturityPhrase(-90)).toBe('Matured 3 mo ago');
    expect(depositValue(100000, 7, 90)).toBe(101726.03);
  });

  it('validates the terms only when some are filled in', () => {
    expect(validateDeposit({ start: '', maturity: '', rate: '' })).toEqual({});
    expect(Object.keys(validateDeposit({ start: '', maturity: '', rate: '7' }))).toEqual(['maturity']);
    expect(Object.keys(validateDeposit({ start: '', maturity: '2027-01-01', rate: '40' }))).toEqual(['rate']);
    expect(validateDeposit({ start: '2027-02-01', maturity: '2027-01-01', rate: '7' }).maturity).toMatch(/after the start/);
    expect(validateDeposit({ start: '2026-01-01', maturity: '2027-01-01', rate: '7.1%' })).toEqual({});
  });

  it('asks for terms on a deposit, shows the amount at maturity and submits them', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const { container } = render(<ManualInvestmentForm assetTypes={[]} defaultType="Fixed Deposits" onSubmit={onSubmit} onCancel={() => {}} />);
    expect(screen.getByText('Deposit terms')).toBeInTheDocument();
    const [start, maturity] = container.querySelectorAll<HTMLInputElement>('input[type="date"]');
    await user.type(screen.getByPlaceholderText('e.g. SBI Fixed Deposit'), 'HDFC FD');
    await user.type(screen.getByPlaceholderText('e.g. 1,00,000'), '1,00,000');
    await user.type(start, '2026-01-01');
    await user.type(maturity, '2027-01-01');
    await user.type(screen.getByPlaceholderText('e.g. 7.1'), '7');
    expect(screen.getByText(/Term 1 yr/)).toBeInTheDocument();
    expect(screen.getByText('₹1,07,185.90')).toBeInTheDocument();
    // Current value left empty: today's estimate is used.
    await user.click(screen.getByRole('button', { name: 'Add investment' }));
    const sent = onSubmit.mock.calls[0][0];
    expect(sent.deposit).toEqual({ startDate: '2026-01-01', maturityDate: '2027-01-01', interestRate: 7 });
    expect(sent.currentValue).toBeGreaterThanOrEqual(100000);
  });

  it('leaves the terms out for other asset types', () => {
    render(<ManualInvestmentForm assetTypes={[]} defaultType="Gold" onSubmit={() => {}} onCancel={() => {}} />);
    expect(screen.queryByText('Deposit terms')).not.toBeInTheDocument();
  });
});
