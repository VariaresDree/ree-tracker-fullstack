import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import LatexRenderer from '../components/LatexRenderer';

const html = (text) => render(<LatexRenderer content={text} inline />).container.querySelector('.math-text').innerHTML;
const up = (s) => `<sup>${s}</sup>`;
const down = (s) => `<sub>${s}</sub>`;

describe('typed powers and subscripts', () => {
  it('are raised and lowered', () => {
    expect(html('2e^(−3t) sin 4t A')).toContain(`2e${up('−3t')} sin 4t A`);
    expect(html('9.75 m/s^2')).toContain(`m/s${up('2')}`);
    expect(html('1.08 x 10^-7 Ω')).toContain(`10${up('-7')} Ω`);
    expect(html('V_CE(sat) and I_a1')).toContain(`V${down('CE')}(sat) and I${down('a1')}`);
    expect(html('01011010_2')).toContain(`01011010${down('2')}`);
    expect(html('As V_{SB} increases')).toContain(`V${down('SB')} increases`);
    expect(html('(a^(3/2) + b^(3/2))^(2/3)')).toContain(`(a${up('3/2')} + b${up('3/2')})${up('2/3')}`);
    expect(html('e^(−(t+1)/τ)')).toContain(`e${up('−(t+1)/τ')}`);
    expect(html('Z = R + jX_L')).toContain(`jX${down('L')}`);
    expect(html('for u_t = αu_xx')).toContain(`u${down('t')} = αu${down('xx')}`);
  });

  it('in a product, a number base and a long exponent', () => {
    expect(html('√3V_LI_L(pf)')).toContain(`√3V${down('L')}I${down('L')}(pf)`);
    expect(html('Q = mc_pΔT, a²I_c, V_supply')).toContain(`mc${down('p')}ΔT, a²I${down('c')}, V${down('supply')}`);
    expect(html('p_cv_c and e^(−gt/v_L)')).toContain(`p${down('c')}v${down('c')} and e${up(`−gt/v${down('L')}`)}`);
    expect(html('4.44fNB_mA')).toContain(`4.44fNB${down('m')}A`);
    expect(html('BFA_16 and (124.33)_6')).toContain(`BFA${down('16')} and (124.33)${down('6')}`);
    expect(html('3^14,000 and H^2/2µ')).toContain(`3${up('14,000')} and H${up('2')}/2µ`);
    expect(html('log_a x, 1^∞, λ^x/x!')).toContain(`log${down('a')} x, 1${up('∞')}, λ${up('x')}/x!`);
  });

  it('stay as typed where raising them could change the meaning, or in code', () => {
    for (const s of ['(AB/CD)^1/2', 'e^-t/RC', 'x^2/3 + y^2/3', '3^2x', '(2 − x)^tan(πx/2)', 'R_TRIG detects an edge', 'my_file_name', 'insert_at_head', 'fill in ____ here']) expect(html(s)).toContain(s);
    expect(html('`x^2`')).toContain('<code>x^2</code>');
    expect(html('$x^2$')).not.toContain('<sup>');
  });
});
