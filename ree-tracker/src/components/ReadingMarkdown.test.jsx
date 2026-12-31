// Where a formula stands in reading text: on lines of its own it is set by FitLines, and
// formulas straight after one another are one group.
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import ReadingMarkdown from './ReadingMarkdown';

const groups = (text) => [...render(<ReadingMarkdown text={text} />).container.querySelectorAll('.fit-lines')]
  .map((g) => [...g.children].map((line) => [...line.querySelectorAll('annotation')].map((a) => a.textContent).join('')));

describe('ReadingMarkdown', () => {
  it('sets steps straight after one another as one group, on one "="; words between them start another', () => {
    expect(groups('**Find reactances.**\n\n$$\nX_L = 3.77\n$$\n\n\n$$\nX_C = 11.31\n$$\n\nThen the impedance:\n\n$$Z = 12.52$$')).toEqual([['X_L{}= 3.77', 'X_C{}= 11.31'], ['Z = 12.52']]);
  });

  it('a line that is only a formula is one, with its full stop dropped', () => {
    expect(groups('Remember:\n$P = VI$.\nfor direct current')).toEqual([['P = VI']]);
  });

  it('a choice or answer that is only a formula starts at the edge, one under text is indented', () => {
    const alone = render(<ReadingMarkdown text="$4.9\ \text{A}$" />).container.querySelector('.fit-lines');
    const under = render(<ReadingMarkdown text={'So\n\n$$I = 4.9$$'} />).container.querySelector('.fit-lines');
    expect(alone.className).not.toContain('ml-6');
    expect(under.className).toContain('ml-6');
  });

  it('a formula in a sentence, a list item or a table stays there', () => {
    expect(groups('Here $a = b$ holds.\n\n- $x = 1$\n\n| q | v |\n|---|---|\n| $x$ | $1$ |')).toEqual([]);
  });
});
