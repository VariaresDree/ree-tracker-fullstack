import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EquationTool from './EquationTool';

const field = (name) => screen.getByRole('textbox', { name });
const answerText = () => screen.getByRole('status').textContent;

describe('EquationTool', () => {
  it('opens on a worked example: the answer, the formula, and the formula with the numbers in it', () => {
    render(<EquationTool id="stress" />);
    expect(answerText()).toMatch(/Stress.*100/);
    expect(screen.getByText('σ = P ÷ A', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('P = 50 kN = 50000 N')).toBeInTheDocument();
    expect(screen.getByText('σ = 50000 ÷ 500 = 100 MPa')).toBeInTheDocument();
  });

  it('solves for whichever is left blank', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.clear(field('Load, P'));
    // Nobody is told off for emptying a box to type in it again.
    expect(answerText()).toBe('Fill in P to find σ.');
    await user.tab();
    await user.tab();
    expect(field('Stress, σ')).toHaveValue('100');
    expect(screen.queryByRole('textbox', { name: 'Load, P' })).not.toBeInTheDocument();
    expect(answerText()).toMatch(/Load.*50/);
  });

  it('retyping a number doesn’t change what’s being found', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.clear(field('Load, P'));
    await user.type(field('Load, P'), '100');
    await user.tab();
    expect(answerText()).toMatch(/Stress.*200/);
  });

  it('or for the one picked under Find', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.click(within(screen.getByRole('radiogroup', { name: 'Find' })).getByRole('radio', { name: 'A' }));
    expect(answerText()).toMatch(/Area.*500/);
  });

  it('works in English units, on the same quantities', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(field('Load, P')).toHaveValue('11240.447');
    expect(screen.getByRole('combobox', { name: 'Unit for Load' })).toHaveValue('lbf');
    expect(answerText()).toMatch(/14503/);
  });

  it('changing a field’s unit changes what the number means', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit for Load' }), 'N');
    expect(answerText()).toMatch(/0\.1/);
  });

  it('moves between a tool’s formulas and keeps what was typed in each', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="motor" />);
    await user.clear(field('Poles, P'));
    await user.type(field('Poles, P'), '6');
    expect(answerText()).toMatch(/1200/);
    const picker = screen.getByRole('combobox', { name: 'Which formula' });
    await user.selectOptions(picker, 'Slip');
    expect(answerText()).toMatch(/2\.77778/);
    await user.selectOptions(picker, 'Synchronous speed');
    expect(answerText()).toMatch(/1200/);
  });

  it('says what can’t be, in words', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="motor" />);
    await user.clear(field('Poles, P'));
    await user.type(field('Poles, P'), '3');
    expect(answerText()).toMatch(/Poles come in pairs/);
  });

  it('gives several answers where the values settle several, and draws them', () => {
    render(<EquationTool id="beam" />);
    for (const name of ['Largest shear', 'Largest moment', 'Largest deflection']) expect(screen.getByText(name, { selector: 'dt' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /beam/i })).toBeInTheDocument();
  });

  it('sends a sum to the calculator', async () => {
    const user = userEvent.setup();
    const onCalculator = vi.fn();
    render(<EquationTool id="stress" onCalculator={onCalculator} />);
    await user.click(screen.getByRole('button', { name: 'Open σ in the calculator' }));
    expect(onCalculator).toHaveBeenCalledWith('50000÷500');
  });
});
