import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EquationTool from './EquationTool';

const field = (name) => screen.getByRole('textbox', { name });
const answerText = () => screen.getByRole('status').textContent;

describe('EquationTool', () => {
  it('opens on a worked example: the answer, the formula, and the formula with the numbers in it', () => {
    render(<EquationTool id="stress" />);
    expect(answerText()).toMatch(/Stress.*100/);
    expect(screen.getByText('σ = P ÷ A', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText('P = 50 kN × 1000 = 50000 N')).toBeInTheDocument();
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
    await user.clear(field('Load, P'));
    await user.type(field('Load, P'), '50');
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
    // On the way to 36, say. Told only once the box is left.
    expect(answerText()).toBe('Keep going…');
    await user.tab();
    expect(answerText()).toMatch(/Poles come in pairs/);
  });

  it('never tells anyone off on the way to 0.7', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="pfcorrection" />);
    const box = field('Power factor now (lagging), pf₁');
    await user.clear(box);
    for (const key of '0.7') {
      await user.type(box, key);
      expect(document.body.textContent).not.toMatch(/has to be/);
    }
  });

  it('opens in English on an English example, and stays in it from formula to formula', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="beam" />);
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(field('Length, L')).toHaveValue('12');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Which formula' }), 'Two supports, load spread evenly');
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    expect(field('Load on each length, w (lbf/ft)')).toHaveValue('600');
    await user.click(screen.getByRole('radio', { name: 'English' }));
    expect(field('Load on each length, w (lbf/ft)')).toHaveValue('600');
  });

  it('still solves for a box emptied, left for its unit, and come back to', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="stress" />);
    await user.clear(field('Load, P'));
    await user.tab();
    await user.tab({ shift: true });
    await user.tab();
    await user.tab();
    expect(answerText()).toMatch(/Load.*50/);
  });

  it('keeps an emptied box when it’s the window that lost focus', () => {
    render(<EquationTool id="stress" />);
    const box = field('Load, P');
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '' } });
    const away = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    fireEvent.blur(box);
    away.mockRestore();
    expect(field('Load, P')).toBeInTheDocument();
  });

  it('gives each of several answers in the unit asked for', async () => {
    const user = userEvent.setup();
    render(<EquationTool id="gasprocess" />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Unit for Work done by the gas' }), 'BTU');
    expect(screen.getByText(/^−70\.\d+ BTU$/)).toBeInTheDocument();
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
