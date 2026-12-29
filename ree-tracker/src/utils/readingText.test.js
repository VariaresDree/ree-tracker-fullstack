import { describe, expect, it } from 'vitest';
import { readingText } from './readingText';

const TIE = '\u2060'; // a word joiner: no line break here
const SPACE = '\u00a0';

describe('readingText', () => {
  it('draws a fraction in a sentence full size, and leaves other math alone', () => {
    expect(readingText('So $V = \\frac{18}{2}$ here')).toBe('So $\\displaystyle V = \\frac{18}{2}$ here');
    expect(readingText('So $V = 9$ here')).toBe('So $V = 9$ here');
    expect(readingText('$$\n\\frac{1}{2}\n$$')).toBe('$$\n\\frac{1}{2}\n$$');
    expect(readingText('It costs \\$5 or \\frac')).toBe('It costs \\$5 or \\frac');
  });

  it('keeps a number with its unit', () => {
    expect(readingText('2 µF and 60 Hz, 9.8 m/s² or 40 °C.')).toBe(`2${SPACE}µF and 60${SPACE}Hz, 9.8${SPACE}m/s² or 40${SPACE}°C.`);
    expect(readingText('$C = 1.5$ µF')).toBe(`$C = 1.5$${TIE}${SPACE}µF`);
    for (const s of ['5 minutes', '2 and 3', '10 volts', '3 steps', '$x$ is', '$x$ at']) expect(readingText(s)).toBe(s);
  });

  it('keeps what touches a formula with it, and Markdown as it was', () => {
    expect(readingText('the $n$th term')).toBe(`the $n$${TIE}th term`);
    expect(readingText('What is $x$?')).toBe(`What is $x$${TIE}?`);
    expect(readingText('($x$)')).toBe(`(${TIE}$x$)`);
    for (const s of ['**$x$**', '| $a$ | $b$ |\n|---|---|\n| $1$ | $2$ |', '- $x$\n- $y$', 'So $x$, then.']) expect(readingText(s)).toBe(s);
  });

  it('takes nothing for nothing', () => {
    expect(readingText('')).toBe('');
    expect(readingText(null)).toBe('');
    expect(readingText(undefined)).toBe('');
  });
});
