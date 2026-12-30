// @vitest-environment jsdom
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import LatexRenderer from '../components/LatexRenderer';
import { readingText } from './readingText';

const SPACE = '\u00a0';

describe('readingText', () => {
  it('draws a fraction in a sentence full size, and leaves other math alone', () => {
    expect(readingText('So $V = \\frac{18}{2}$ here')).toBe('So $\\displaystyle V = \\frac{18}{2}$ here');
    expect(readingText('So $V = 9$ here')).toBe('So $V = 9$ here');
    expect(readingText('$$\n\\frac{1}{2}\n$$')).toBe('$$\n\\frac{1}{2}\n$$');
    expect(readingText('It costs \\$5 or $x$')).toBe('It costs \\$5 or $x$');
  });

  it('keeps a number with its unit', () => {
    expect(readingText('2 µF and 60 Hz, 9.8 m/s² or 40 °C.')).toBe(`2${SPACE}µF and 60${SPACE}Hz, 9.8${SPACE}m/s² or 40${SPACE}°C.`);
    expect(readingText('$C = 1.5$ µF')).toBe('$C = 1.5\\ \\mu \\text{F}$');
    expect(readingText('$g = 9.8$ m/s², $T = 25^\\circ$C and $k = 3$ kJ/kg·K.'))
      .toBe('$g = 9.8\\ \\text{m/s}²$, $T = 25^\\circ\\text{C}$ and $k = 3\\ \\text{kJ/kg}{\\cdot}\\text{K}$.');
    expect(readingText('$R = 1.1$ m⁻¹ and $h = 5$ W/m²·K')).toBe('$R = 1.1\\ \\text{m}⁻¹$ and $h = 5\\ \\text{W/m}²{\\cdot}\\text{K}$');
    for (const s of ['5 minutes', '2 and 3', '10 volts', '3 steps', '$x$ is', '$x$ at', '$x$ hours', '$x$ Ampere']) expect(readingText(s)).toBe(s);
  });

  it('keeps a power of ten, and a complex number, in one piece', () => {
    expect(readingText('$L = 2 \\times 10^{-4} \\ln x$')).toBe('$L = {2 \\times 10^{-4}} \\ln x$');
    expect(readingText('$Z = 20 + j15$ Ω')).toBe('$Z = {20 + j15}\\ \\Omega $');
    for (const s of ['$x^2 \\times 10^3$', '$\\sqrt2 \\times 10^3$', '$a + jb$', '$3 \\times 5$']) expect(readingText(s)).toBe(s);
  });

  it('keeps what touches a formula with it, and Markdown as it was', () => {
    expect(readingText('the $n$th term')).toBe('the $n\\text{th}$ term');
    expect(readingText('What is $x$?')).toBe('What is $x\\text{?}$');
    expect(readingText('the $x$-axis, at $12$%: ')).toBe('the $x\\text{-}$axis, at $12\\%$: ');
    expect(readingText('a pitch ($360^\\circ$) of ₱$5$')).toBe('a pitch $(360^\\circ$) of $₱5$');
    expect(readingText('($\\frac{1}{2}$)')).toBe('$(\\displaystyle \\frac{1}{2}$)');
    for (const s of ['**$x$**', '| $a$ | $b$ |\n|---|---|\n| $1$ | $2$ |', '- $x$\n- $y$', 'So $x$, then.']) expect(readingText(s)).toBe(s);
  });

  it('joins formulas left touching', () => {
    expect(readingText('a $3$-$4$-$5$ triangle')).toBe('a $3\\text{-} 4\\text{-} 5$ triangle');
    expect(readingText('$x$($y$)')).toBe('$x (y$)');
    expect(readingText('$x$ and $y$')).toBe('$x$ and $y$');
  });

  it('draws what it moved in', () => {
    for (const s of ['$C = 1.5$ µF', '($R$) in Ω', '$k$ kJ/kg·K', '$\\theta$ °C', '“$x$”', '₱$5$', '$x^2$ m³/s?', '$5$%', '$t$ Ω-m', '$R$ m⁻¹', '$h$ W/m²·K', '$3$-$4$-$5$', '$n$:$m$']) {
      const { container } = render(createElement(LatexRenderer, { content: readingText(s) }));
      expect(container.querySelector('.katex-error'), s).toBeNull();
      expect(container.querySelector('.katex'), s).toBeTruthy();
    }
  });

  it('takes nothing for nothing', () => {
    expect(readingText('')).toBe('');
    expect(readingText(null)).toBe('');
    expect(readingText(undefined)).toBe('');
  });
});
