import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { convert } from '@ree/shared/units';
import ConvertDrill from './ConvertDrill';

const asked = () => screen.getByRole('heading', { level: 3 }).textContent.match(/^(\S+) (.+) is how many (.+)\?$/).slice(1);

describe('ConvertDrill', () => {
  it('ten questions, each answered in place with its multiplier, then a score with what was missed', async () => {
    const user = userEvent.setup();
    render(<ConvertDrill />);
    await user.selectOptions(screen.getByLabelText('Quiz me on'), 'mechanics');
    await user.click(screen.getByRole('button', { name: 'Start' }));
    for (let i = 1; i <= 10; i += 1) {
      expect(screen.getByText(`${i} of 10`)).toBeInTheDocument();
      asked();
      const choices = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button');
      expect(choices).toHaveLength(4);
      await user.click(choices[0]);
      expect(screen.getByRole('status').textContent).toMatch(/^(Right|It’s )/);
      // Once is enough: a second tap doesn't change the answer.
      expect(within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button').every((b) => b.disabled || b.getAttribute('aria-disabled') === 'true')).toBe(true);
      await user.click(screen.getByRole('button', { name: i === 10 ? 'See the score' : 'Next' }));
    }
    expect(screen.getByRole('heading', { name: /of 10 right/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go again' }));
    expect(screen.getByText('1 of 10')).toBeInTheDocument();
  });

  it('knows a right answer when it’s tapped', async () => {
    const user = userEvent.setup();
    render(<ConvertDrill />);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    const [value, from, to] = asked();
    const { UNIT_CATEGORIES } = await import('@ree/shared/units');
    const cat = UNIT_CATEGORIES.find((c) => c.units.some((u) => u.id === from) && c.units.some((u) => u.id === to) && c.pairs);
    const right = convert(cat.id, Number(value), from, to);
    const best = within(screen.getByRole('group', { name: 'Choices' })).getAllByRole('button').sort((a, b) => Math.abs(parseFloat(a.textContent.replace('−', '-')) - right) - Math.abs(parseFloat(b.textContent.replace('−', '-')) - right))[0];
    await user.click(best);
    expect(screen.getByRole('status').textContent).toMatch(/^Right/);
  });
});
