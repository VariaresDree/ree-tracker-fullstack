// The fast card-math path (2026-11-18): formulas split one result per line, plain
// text with $…$ rendered straight by KaTeX, and anything Markdown handed back.
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MathText } from './fastMath';
import katex from 'katex';
import { breakBeforeSigns, looseBrackets, formulaLines, inColumns, mathSegments, katexHtml, splitSum, stackLines, wrapPieces, chunked } from './fastMathText';
import { readingText } from '../../utils/readingText';
import LazyMount from './LazyMount';

describe('formulaLines', () => {
  it('splits a packed formula at top-level ; and qquad', () => {
    expect(formulaLines(String.raw`$x(t) = x_\infty + (x_0 - x_\infty)e^{-t/\tau};\qquad \tau = RC$`))
      .toEqual([String.raw`$x(t) = x_\infty + (x_0 - x_\infty)e^{-t/\tau}$`, String.raw`$\tau = RC$`]);
    expect(formulaLines(String.raw`$\zeta = \frac{\alpha}{\omega_0}\ (\text{series}),\qquad Q = \frac{1}{2\zeta}$`))
      .toEqual([String.raw`$\zeta = \frac{\alpha}{\omega_0}\ (\text{series})$`, String.raw`$Q = \frac{1}{2\zeta}$`]);
  });

  it('never splits inside braces, at thin-space spacing, or a single-result formula', () => {
    const one = String.raw`$i = \frac{V}{R}\;\text{(a; b)}\left(1 - e^{-t}\right)$`;
    expect(formulaLines(one)).toEqual([one]);
    expect(formulaLines('$a = b$')).toEqual(['$a = b$']);
    expect(formulaLines(String.raw`$\begin{cases} a; b \end{cases}$`)).toHaveLength(1);
    expect(formulaLines('8.854 F/m')).toEqual(['8.854 F/m']);
  });

  it('takes several blocks, each on lines of its own', () => {
    expect(formulaLines('$$\na = 1\n$$\n\n$$\nb = 2,\\qquad c = 3\n$$')).toEqual(['$a = 1$', '$b = 2$', '$c = 3$']);
    expect(formulaLines('$a = 1$\n$b = 2$')).toEqual(['$a = 1$', '$b = 2$']);
  });

  it('three results become three lines, with their separators trimmed', () => {
    expect(formulaLines(String.raw`$\text{over: } A;\quad \text{critical: } B;\quad \text{under: } C$`))
      .toEqual([String.raw`$\text{over: } A$`, String.raw`$\text{critical: } B$`, String.raw`$\text{under: } C$`]);
  });
});

describe('inColumns: what a group of lines stands on', () => {
  // The owner's two examples (2026-12-31): the lines ran on and broke anywhere.
  it('an arrow, when every line has one, rather than the < before it', () => {
    expect(inColumns(formulaLines('$|x| < a \\iff -a < x < a;\\quad |x| > a \\iff x < -a \\text{ or } x > a$'))).toEqual([
      ['$|x| < a$', '${}\\iff -a < x < a$'], ['$|x| > a$', '${}\\iff x < -a \\text{ or } x > a$'],
    ]);
  });
  it('a label', () => {
    expect(inColumns(formulaLines('$\\text{Y-Y}: \\frac{V}{a};\\quad \\text{Y-}\\Delta: \\frac{V}{\\sqrt3a}$'))).toEqual([
      ['$\\text{Y-Y}:$', '$\\;\\frac{V}{a}$'], ['$\\text{Y-}\\Delta:$', '$\\;\\frac{V}{\\sqrt3a}$'],
    ]);
    expect(inColumns(['$\\text{end load: } PL$', '$\\text{uniform: } \\frac{wL^2}{2}$'])).toEqual([['$\\text{end load: }$', '$PL$'], ['$\\text{uniform: }$', '$\\frac{wL^2}{2}$']]);
  });
  it('the first "=", with a line that carries on under it', () => {
    expect(inColumns(['$P_d = E_bI_a$', '$= T\\omega$', '${}+ 3$'])).toEqual([['$P_d$', '${}= E_bI_a$'], ['', '${}= T\\omega$'], ['', '$\\quad {}+ 3$']]);
  });
  it('nothing, for one line or when a line has no sign', () => {
    expect(inColumns(['$a = b$'])).toBeNull();
    expect(inColumns(['$a = b$', '$\\text{for all } n$'])).toBeNull();
  });
});

describe('splitSum', () => {
  it('starts the second line with the sign nearest the middle', () => {
    expect(splitSum('$\\cos(c) = \\cos(a)\\cos(b) + \\sin(a)\\sin(b)\\cos(C)$')).toEqual(['$\\cos(c) = \\cos(a)\\cos(b)$', '${}+ \\sin(a)\\sin(b)\\cos(C)$']);
  });
  it('never at a minus that isn’t a subtraction, a subscript’s sign, inside a bracket, or left of the "="', () => {
    for (const tex of ['$x = -b$', '$v_+ = v_-$', '$y = (a + b)c$', '$HHV - LHV = h$', '$x = 2 \\times -3$']) expect(splitSum(tex), tex).toBeNull();
  });
});

// A line cut off an empty piece of itself was as wide as before and was cut again, for ever: the page froze (2026-12-31).
describe('breaking a line comes to an end', () => {
  it.each([
    '${}- 2(50.0t)(70.0t)(0.5)$', '${}+ a$', '$- a$', '$= -a$', '${}- a - b + c$',
    '$x = - a + b - c = {}- d + e \\Rightarrow {}+ f$',
  ])('%s', (tex) => {
    let rows = [tex];
    for (let round = 0; round < 12; round += 1) {
      const next = rows.flatMap((r) => stackLines(r) ?? splitSum(r) ?? [r]);
      if (next.length === rows.length) break;
      rows = next;
    }
    expect(rows.flatMap((r) => splitSum(r) ?? [])).toEqual([]);
    for (const r of rows) expect(r.replace(/[${}\s]/g, ''), rows.join(' | ')).not.toBe('');
  });
});

describe('breakBeforeSigns', () => {
  it('lets a formula in a sentence break before a sign, never after it, and still draws', () => {
    const tex = breakBeforeSigns('P_d = E_bI_a \\approx T\\omega');
    expect(tex).toBe('P_d \\allowbreak =\\nobreak  E_bI_a \\allowbreak \\approx\\nobreak  T\\omega');
    const parts = [...katex.renderToString(tex, { throwOnError: true }).matchAll(/class="base"/g)];
    expect(parts).toHaveLength(3); // P_d | = E_bI_a | ≈ Tω: each piece keeps its sign
  });
  it('a long piece with nowhere else to break may break after its sign', () => {
    expect(breakBeforeSigns('Q = 2\\pi(\\text{maximum energy stored})/(\\text{energy lost per cycle})')).not.toContain('nobreak');
    expect(breakBeforeSigns('y = \\text{a first rather long term} + \\text{a second rather long term}')).toContain('=\\nobreak');
  });
});

describe('mathSegments and MathText', () => {
  it('splits text and math, and hands Markdown back', () => {
    expect(mathSegments('current at time $t$')).toEqual([{ math: false, value: 'current at time ' }, { math: true, value: 't' }]);
    expect(mathSegments('**bold** $x$')).toBeNull();
    expect(mathSegments('$$x$$')).toBeNull();
    expect(mathSegments('a stray $ sign')).toBeNull();
    expect(mathSegments('plain words')).toEqual([{ math: false, value: 'plain words' }]);
    expect(mathSegments('$|x|$ and **bold**')).toBeNull();
    expect(mathSegments('a | b')).toBeNull();
  });

  // 215 cards were drawn small, as text, for an absolute value or a bracket.
  it('a | or [ inside a formula is math, not Markdown', () => {
    for (const tex of [String.raw`|x_1 - x_2| = \frac{\sqrt{b^2 - 4ac}}{|a|}`, 'P[A]', 'a*b', String.raw`\begin{bmatrix}a\\[4pt]b\end{bmatrix}`]) {
      expect(mathSegments(`$${tex}$`)).toEqual([{ math: true, value: tex }]);
    }
    const { container } = render(<MathText content="$|a| = \frac{1}{2}$" display />);
    expect(container.querySelector('.katex-display')).not.toBeNull();
  });

  it('draws math with KaTeX and caches it', () => {
    const { container } = render(<MathText content="the ratio $\frac{a}{b}$ here" />);
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.textContent).toContain('the ratio');
    expect(katexHtml(String.raw`\frac{a}{b}`)).toBe(katexHtml(String.raw`\frac{a}{b}`));
    const { container: d } = render(<MathText content="$x^2$" display />);
    expect(d.querySelector('.katex-display')).not.toBeNull();
  });

  it('draws a peso inside a unit, and an apostrophe as one', () => {
    const { container } = render(<><MathText content="$\text{₱/kWh}$" /><MathText content="$₱500$" /><MathText content="$(\text{the motor\'s hp})$" /></>);
    expect(container.querySelector('.katex-error')).toBeNull();
    expect(container.textContent).toContain('₱/kWh');
    expect(container.textContent).toContain("the motor's hp");
  });

  it('a bad formula shows in place instead of throwing', () => {
    const { container } = render(<MathText content="$\frac{a}$" />);
    expect(container.textContent.length).toBeGreaterThan(0);
  });
});

describe('LazyMount', () => {
  it('renders at once where IntersectionObserver is missing, and chunks a list', () => {
    const { getByText } = render(<LazyMount estimate={100}><p>inside</p></LazyMount>);
    expect(getByText('inside')).toBeTruthy();
    expect(chunked([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

// A phone showed Wallis's Formula as red code: it was too wide, and the cut fell inside its cases.
describe('a formula is never cut where KaTeX can’t read the halves', () => {
  const CUTS = [
    String.raw`$\int_0^{\pi/2}\sin^n x\,dx = \int_0^{\pi/2}\cos^n x\,dx = \frac{(n - 1)!!}{n!!}\cdot\begin{cases}\frac{\pi}{2} & n \text{ even}\\ 1 & n \text{ odd}\end{cases}$`,
    String.raw`$y_{n+1} = y_n + \frac{h}{2}\left[f(x_n, y_n) + f\big(x_{n+1},\ y_n + h\,f(x_n, y_n)\big)\right]$`,
    String.raw`$G = \left(\frac{x_1 + x_2 + x_3}{3},\ \frac{y_1 + y_2 + y_3}{3}\right)$`,
    String.raw`$\bar{X} \approx N\!\left(\mu,\ \frac{\sigma^2}{n}\right)\quad \text{for } n \ge 30$`,
    String.raw`$B^2 - 4AC \begin{cases} < 0 & \text{ellipse} \\ = 0 & \text{parabola} \\ > 0 & \text{hyperbola} \end{cases}$`,
    String.raw`$x \in \left\{0,\ 1,\ 2\right\},\qquad P(A;\ B) = 0$`,
  ];
  const renders = (text) => mathSegments(text).filter((p) => p.math).forEach((p) => {
    expect(() => katex.renderToString(p.value, { throwOnError: true, displayMode: true }), p.value).not.toThrow();
  });

  it.each(CUTS)('%s', (tex) => {
    for (const line of formulaLines(tex)) {
      renders(line);
      renders(readingText(wrapPieces(line)));
      for (const part of stackLines(line) || []) {
        renders(part);
        renders(readingText(wrapPieces(part)));
      }
    }
  });
});

describe('stackLines', () => {
  it('gives each statement of a list its line, then each = after the first', () => {
    expect(stackLines(String.raw`$a = 1,\ b = 2,\quad c = 3$`)).toEqual(['$a = 1$', '$b = 2$', '$c = 3$']);
    expect(stackLines(String.raw`$V = IR = \frac{P}{I}$`)).toEqual(['$V = IR$', String.raw`$= \frac{P}{I}$`]);
    expect(stackLines('$V = IR$')).toBeNull();
  });

  it('counts the "=" a carried-on line starts with', () => {
    expect(stackLines('$= 1(-3) = -3 + 12 = 9$')).toEqual(['$= 1(-3)$', '$= -3 + 12$', '$= 9$']);
  });

  it('starts a new statement at an arrow, and keeps its = with it', () => {
    expect(stackLines(String.raw`$FC_1 + v_1x = FC_2 + v_2x\ \Rightarrow\ x = \frac{FC_2 - FC_1}{v_1 - v_2}$`))
      .toEqual(['$FC_1 + v_1x = FC_2 + v_2x$', String.raw`$\Rightarrow\ x = \frac{FC_2 - FC_1}{v_1 - v_2}$`]);
    expect(stackLines(String.raw`$a + jb = c + jd \iff a = c \text{ and } b = d$`)).toEqual(['$a + jb = c + jd$', String.raw`$\iff a = c \text{ and } b = d$`]);
  });

  it('gives no line of its own to a bare number in a list', () => {
    expect(stackLines(String.raw`$n = 1,\ 2,\ 3$`)).toBeNull();
  });

  it('leaves an = inside brackets, a limit or a fraction alone', () => {
    expect(stackLines(String.raw`$S = \sum_{k=1}^{n} f(k = 2)\ \text{(n = 3)}$`)).toBeNull();
    expect(stackLines(String.raw`$P(X = 1) = P(Y = 2) = \frac{a = b}{c}$`)).toEqual(['$P(X = 1) = P(Y = 2)$', String.raw`$= \frac{a = b}{c}$`]);
  });

  it('reads a formula written on its own line', () => {
    expect(formulaLines('$$\nL = \\int_a^b y\\,dx\n$$')).toEqual(['$L = \\int_a^b y\\,dx$']);
  });
});

describe('wrapPieces', () => {
  it('breaks a list after its commas and at quad, keeping math as math', () => {
    expect(wrapPieces(String.raw`$a = 1,\ b = 2,\quad c = 3$`)).toBe('$a = 1,$ $b = 2,$ $c = 3$');
  });

  it('keeps a bracket with its words, and a short bracket in one piece', () => {
    expect(wrapPieces(String.raw`$V_1 = V_2\ (\text{intermediate temperatures})$`)).toBe('$V_1 = V_2$ (intermediate temperatures)');
    expect(wrapPieces(String.raw`$P = k(V - V_d)^2$`)).toBe('$P = k{(V - V_d)}^2$');
    expect(wrapPieces(String.raw`$y = f(x)\left(a + b\right)$`)).toBe(String.raw`$y = f(x)\left(a + b\right)$`);
  });

  it('turns top-level text runs into words, never one inside a fraction', () => {
    expect(wrapPieces(String.raw`$\text{first digit } 0\text{–}6: \text{solids}$`)).toBe('first digit $0$–$6:$ solids');
    expect(wrapPieces(String.raw`$v = \frac{\text{distance}}{t}$`)).toBe(String.raw`$v = \frac{\text{distance}}{t}$`);
    expect(wrapPieces(String.raw`$|A| \ge 29\quad (\text{three sections})$`)).toBe(String.raw`$|A| \ge 29$ (three sections)`);
  });
});

describe('a bracket longer than the screen', () => {
  it('gets brackets a line can break inside, and still draws', () => {
    const loose = looseBrackets(String.raw`$E = r^2\left(\frac{x}{r}a_x + \frac{y}{r}a_y\right)$`);
    expect(loose).toBe(String.raw`$E = r^2\Bigl(\frac{x}{r}a_x + \frac{y}{r}a_y\Bigr)$`);
    expect(looseBrackets(String.raw`\left\{ x \right. + \left\lvert y \right\rvert`)).toBe(String.raw`\Bigl\{ x  + \Bigl\lvert y \Bigr\rvert`);
    const { container } = render(<MathText content={wrapPieces(loose)} />);
    expect(container.querySelector('.katex')).toBeTruthy();
    expect(container.querySelector('.katex-error')).toBeNull();
  });
});
