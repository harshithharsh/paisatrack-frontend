import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ManualInvestmentForm, validateManual } from '@/components/ManualInvestments';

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
      name: 'SBI FD', assetType: 'Fixed Deposits', quantity: null, investedAmount: 100000, currentValue: 107500,
    });
  });
});
