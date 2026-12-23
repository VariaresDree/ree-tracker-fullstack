import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel({ dynamicTOS: { Mathematics: ['Algebra', 'Calculus 1'], EE: ['Machines'] } }) }));
const { default: BankTotals } = await import('./BankTotals');
const { default: TopicCounts } = await import('./TopicCounts');

describe('BankTotals', () => {
  it('says how many, with separators, on one line', () => {
    render(<BankTotals stats={{ total: 37487, math: 13810, esas: 11268, ee: 12409 }} onRefresh={() => {}} />);
    for (const n of ['37,487', '13,810', '11,268', '12,409']) expect(screen.getByText(n)).toBeInTheDocument();
  });
  it('a refresh that fails says so, and can be tried again', async () => {
    const onRefresh = vi.fn().mockRejectedValue(new Error('x'));
    render(<BankTotals stats={{}} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh counts' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Refresh counts' })).toBeEnabled();
  });
});

describe('TopicCounts', () => {
  it('lists every topic with its count, none included', () => {
    render(<TopicCounts counts={{ Math_Algebra: 1204, EE_Machines: 9 }} />);
    expect(screen.getByText('Algebra').parentElement).toHaveTextContent('Algebra1,204');
    expect(screen.getByText('Calculus 1').parentElement).toHaveTextContent('Calculus 10');
  });
});
