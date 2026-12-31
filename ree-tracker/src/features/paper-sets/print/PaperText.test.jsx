// What a formula does on paper: lines of its own line up, a long choice is fitted, a sentence keeps the paper's type.
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { PaperChoice, PaperText } from './PaperText';

const draw = (ui) => render(ui).container;

describe('PaperText', () => {
  it('lines up a solution’s steps, and leaves a fraction in a sentence small', () => {
    const c = draw(<PaperText className="ree-sol-text" text={'Use $\\frac{a}{b}$ here.\n\n$$X_L = 3$$\n\n$$X_C = 11$$'} />);
    expect(c.querySelector('.ree-sol-text .fit-lines[data-columns]').children).toHaveLength(2);
    expect(c.textContent).not.toContain('displaystyle');
  });
});

describe('PaperChoice', () => {
  it('stays on its letter’s line when short, and is fitted when it holds two results or is long', () => {
    expect(draw(<PaperChoice text="$4.9\ \text{A}$" />).querySelector('.fit-lines')).toBeNull();
    expect(draw(<PaperChoice text="$a = 1;\quad b = 2$" />).querySelectorAll('[data-line]')).toHaveLength(2);
    expect(draw(<PaperChoice text={`$4\\pi\\int_0^1 \\sqrt{${'a^2b^2 + '.repeat(9)}c^2}\\,dx$`} />).querySelector('.fit-lines')).not.toBeNull();
  });
});
