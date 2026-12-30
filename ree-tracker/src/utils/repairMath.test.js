import { describe, expect, it } from 'vitest';
import { plainDollars, repairMath } from './repairMath';

const T = String.raw;

describe('repairMath', () => {
  it('gives formula code with no $ marks its own', () => {
    expect(repairMath(T`101 \text{k}\Omega`)).toBe(T`$101\ \text{k}\Omega$`);
    expect(repairMath(T`135\angle 0^{\circ}\ \text{V}`)).toBe(T`$135\angle 0^{\circ}\ \text{V}$`);
    expect(repairMath(T`1.44 \times 10^{-4} \text{ N/m, attractive}`)).toBe(T`$1.44 \times 10^{-4} \text{ N/m, attractive}$`);
    expect(repairMath(T`\frac{8s+11}{(s+1)(s+2)}`)).toBe(T`$\frac{8s+11}{(s+1)(s+2)}$`);
  });

  it('and leaves the words round it as words', () => {
    expect(repairMath(T`107 \Omega inductive`)).toBe(T`$107\ \Omega$ inductive`);
    expect(repairMath(T`transformed with a factor of \sqrt{3}.`)).toBe(T`transformed with a factor of $\sqrt{3}$.`);
    expect(repairMath(T`\frac{1}{\sqrt{2}} (or -3 dB)`)).toBe(T`$\frac{1}{\sqrt{2}}$ (or -3 dB)`);
    expect(repairMath(T`A 1\,k\Omega resistor at 300\,K`)).toBe(T`A $1\,k\Omega$ resistor at $300\,K$`);
    expect(repairMath(T`**Answer:** 2.07\ \text{kW}.`)).toBe(T`**Answer:** $2.07\ \text{kW}$.`);
    expect(repairMath(T`- \frac{5}{s+2} – adds numerators`)).toBe(T`- $\frac{5}{s+2}$ – adds numerators`);
    expect(repairMath(T`3. **Find area.** A = \frac{50}{0.99}=50.5 m²`)).toBe(T`3. **Find area.** $A = \frac{50}{0.99}=50.5$ m²`);
  });

  it('joins a closing $ left on the next line, and reads \\( … \\)', () => {
    expect(repairMath('$R = 5\\ \\Omega\n$\n2. Next')).toBe('$R = 5\\ \\Omega$\n2. Next');
    expect(repairMath('$x = \\frac{4}{8}\n= 0.5$ then')).toBe('$x = \\frac{4}{8} = 0.5$ then');
    expect(repairMath(T`about \(\frac{\pi}{2}\) rad`)).toBe(T`about $\frac{\pi}{2}$ rad`);
  });

  it('keeps a price inside a formula, and a matrix in \\[ … \\], whole', () => {
    expect(repairMath(T`**Payment.** $A = \$3{,}920$, or \$3,900.`)).toBe(T`**Payment.** $A = \char36{}3{,}920$, or \$3,900.`);
    expect(plainDollars(repairMath(T`$1.5 \times \$2 = \$3$`))).toBe(T`$1.5 \times \$2 = \$3$`);
    const matrix = T`given by \[Z=\begin{bmatrix}0.05 & 0.02\\0.02 & 0.04\end{bmatrix}\ \text{pu}\] at $1.05\ \text{pu}$, find $I_{f1}$`;
    expect(repairMath(matrix)).toBe(matrix);
  });

  it('drops a closing $ that nothing opened', () => {
    expect(repairMath(T`a capacity of 50.0\ \text{MW}$. It serves 40.0\ \text{MW}$ and makes $2.16 \times 10^7\ \text{kWh}$.`))
      .toBe(T`a capacity of $50.0\ \text{MW}$. It serves $40.0\ \text{MW}$ and makes $2.16 \times 10^7\ \text{kWh}$.`);
    expect(repairMath(T`$P = 5\ \text{W}$ is used`)).toBe(T`$P = 5\ \text{W}$ is used`);
  });

  it('mends a unit left open, and line breaks stored as \\n', () => {
    expect(repairMath(T`The 5.00\text{ pu option is wrong. The 2.00\text{ pu option too.}`)).toBe(T`The $5.00\text{ pu}$ option is wrong. The $2.00\text{ pu}$ option too.`);
    expect(repairMath(T`**Answer:** 0.01 \Omega\n**Why:** \nu is ν`)).toBe('**Answer:** $0.01\\ \\Omega$\n**Why:** $\\nu$ is ν');
  });

  it('touches nothing that is already right', () => {
    for (const s of ['plain words', T`$\frac{1}{2}$ and $x$`, '$$\nx = \\frac{1}{2}\n$$', T`owes \$5,000`, 'a\n\n$$\ny\n$$\n\nb', T`the \`\nl\` command`, '| a | b |\n|---|---|\n| $x$ | 2 |', '']) expect(repairMath(s)).toBe(s);
  });
});
