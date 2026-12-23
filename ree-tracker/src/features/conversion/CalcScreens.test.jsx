import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Calculator from './Calculator';

const setup = async (mode) => {
  const user = userEvent.setup();
  render(<Calculator />);
  if (mode) await user.click(screen.getByRole('radio', { name: mode }));
  return user;
};
const press = async (user, ...names) => { for (const name of names) await user.click(screen.getByRole('button', { name })); };
const answer = () => screen.getByRole('status', { name: 'Answer' });

describe('Calculator modes', () => {
  it('counts: 10 nCr 3 from the keypad', async () => {
    const user = await setup();
    await press(user, '1', '0', 'Inverse functions', 'Combinations', '3', 'Equals');
    expect(answer()).toHaveTextContent('120');
  });

  it('complex: a polar over a rectangular, read out both ways', async () => {
    const user = await setup('Complex');
    await user.type(screen.getByRole('textbox', { name: 'Sum' }), '100∠0/(3+j4)');
    expect(answer()).toHaveTextContent('12 − j16');
    expect(answer()).toHaveTextContent('20 ∠ −53.1301°');
    await press(user, 'Equals');
    // It goes on from the answer.
    await press(user, 'Multiply', '2', 'Equals');
    expect(answer()).toHaveTextContent('24 − j32');
  });

  it('what’s typed in one mode is still there after a look at another', async () => {
    const user = await setup();
    await user.type(screen.getByRole('textbox', { name: 'Sum' }), '2+3');
    await user.click(screen.getByRole('radio', { name: 'Equations' }));
    await user.click(screen.getByRole('radio', { name: 'Standard' }));
    expect(screen.getByRole('textbox', { name: 'Sum' })).toHaveValue('2+3');
  });

  it('equations: a quadratic with its discriminant', async () => {
    const user = await setup('Equations');
    for (const [name, v] of [['x²', '1'], ['x', '-5'], ['Number', '6']]) {
      const box = screen.getByRole('textbox', { name });
      await user.clear(box);
      await user.type(box, v);
    }
    const out = within(screen.getByRole('status'));
    expect(out.getByText('x₁ = 3')).toBeInTheDocument();
    expect(out.getByText('x₂ = 2')).toBeInTheDocument();
    expect(screen.getByText(/b² − 4ac = 1, above zero: two different real roots/)).toBeInTheDocument();
  });

  it('equations: two unknowns, and none of them told off while half filled', async () => {
    const user = await setup('Equations');
    await user.selectOptions(screen.getByLabelText('Solve'), '2 unknowns');
    expect(screen.getByRole('status')).toHaveTextContent('x = 2');
    await user.clear(screen.getByRole('textbox', { name: 'Equation 1, x' }));
    expect(screen.getByRole('status')).toHaveTextContent('Fill in every box');
  });

  it('bases: one number in all four, with the method', async () => {
    const user = await setup('Base-N');
    await user.type(screen.getByLabelText('Number'), '1011');
    for (const [label, v] of [['Octal', '13'], ['Decimal', '11'], ['Hex', 'B']]) expect(screen.getByText(label, { selector: 'dt' }).parentElement).toHaveTextContent(v);
    expect(screen.getByText('1×2³ + 0×2² + 1×2¹ + 1×2⁰ = 11')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Number'), '2');
    expect(screen.getByText('2 isn’t a base 2 digit.')).toBeInTheDocument();
  });
});
