import { describe, it, expect } from 'vitest';
import { BOARD_GROUPS } from '@ree/shared/boardItems';
import { evaluate } from '../calc';
import { categoryById, convert, unitIn } from '@ree/shared/units';
import { TOOL_GROUPS, TOOLS } from '../toolList';
import { TOOL_ICONS } from '../unitTiles';
import { EQUATION_TOOLS } from './tools';
import { answer, findable, startOf, switchSystem } from './solve';

const eqOf = (tool, id) => EQUATION_TOOLS[tool].find((e) => e.id === id);
/** Work an equation: `given` is { k: 'text' } or { k: ['text', 'unit'] }. */
const work = (tool, id, { find, system = 'si', given = {}, inUnit = {} }) => {
  const eq = eqOf(tool, id);
  const state = startOf(eq, system);
  if (find) state.find = find;
  for (const [k, v] of Object.entries(given)) {
    if (Array.isArray(v)) [state.text[k], state.units[k]] = v;
    else state.text[k] = v;
  }
  Object.assign(state.units, inUnit);
  const got = answer(eq, state);
  if (!got.outs) return got;
  return Object.fromEntries(got.outs.map((o) => [o.k, o.value]));
};

const everyEquation = Object.entries(EQUATION_TOOLS).flatMap(([tool, eqs]) => eqs.map((eq) => [`${tool}/${eq.id}`, eq]));

// Worked examples from textbooks and reference sheets, to the figures they print.
describe('published examples', () => {
  it('series RLC: 12 Ω, 0.15 H, 100 µF on 100 V, 50 Hz', () => {
    const r = work('rlc', 'series', { given: { R: '12', L: ['0.15', 'H'], C: ['100', 'µF'], V: '100', f: '50' } });
    expect(r.XL).toBeCloseTo(47.12, 1);
    expect(r.XC).toBeCloseTo(31.83, 1);
    expect(r.Z).toBeCloseTo(19.4, 1);
    expect(r.I).toBeCloseTo(5.17, 1);
    expect(r.th).toBeCloseTo(51.9, 1);
  });
  it('a circuit without one of the parts: 3 Ω with 4 Ω of either is 5 Ω, 53.13° one way or the other', () => {
    const rl = work('rlc', 'seriesRL', { given: { R: '3', L: [String(4 / (2 * Math.PI * 60)), 'H'], V: '100', f: '60' } });
    expect([rl.Z, rl.I, rl.th].map((x) => +x.toFixed(2))).toEqual([5, 20, 53.13]);
    const rc = work('rlc', 'seriesRC', { given: { R: '3', C: [String(1 / (2 * Math.PI * 60 * 4)), 'F'], V: '100', f: '60' } });
    expect([rc.Z, rc.I, rc.th].map((x) => +x.toFixed(2))).toEqual([5, 20, -53.13]);
    // In parallel the same two make 1 ÷ √(1/9 + 1/16) = 2.4 Ω, and the angle is 36.87°.
    const pl = work('rlc', 'parallelRL', { given: { R: '3', L: [String(4 / (2 * Math.PI * 60)), 'H'], V: '100', f: '60' } });
    expect([pl.Z, pl.th].map((x) => +x.toFixed(2))).toEqual([2.4, 36.87]);
    const pc = work('rlc', 'parallelRC', { given: { R: '3', C: [String(1 / (2 * Math.PI * 60 * 4)), 'F'], V: '100', f: '60' } });
    expect([pc.Z, pc.th].map((x) => +x.toFixed(2))).toEqual([2.4, -36.87]);
  });
  it('parallel RLC: 1 kΩ, 142 mH, 160 µF on 240 V, 60 Hz', () => {
    const r = work('rlc', 'parallel', { given: { R: ['1', 'kΩ'], L: ['142', 'mH'], C: ['160', 'µF'], V: '240', f: '60' } });
    expect(r.XL).toBeCloseTo(53.54, 1);
    expect(r.XC).toBeCloseTo(16.58, 1);
    expect(r.Z).toBeCloseTo(24.0, 1);
    expect(r.I).toBeCloseTo(10, 1);
  });
  it('resonance: 30 Ω, 20 mH, 2 µF peaks at 796 Hz with Q 3.33 and 238 Hz of bandwidth', () => {
    const r = work('resonance', 'series', { given: { R: '30', L: ['20', 'mH'], C: ['2', 'µF'] } });
    expect(r.f0).toBeCloseTo(795.8, 0);
    expect(r.Q).toBeCloseTo(3.33, 2);
    expect(r.BW).toBeCloseTo(238.7, 0);
    // A parallel circuit's Q is the other way up.
    expect(work('resonance', 'parallel', { given: { R: '30', L: ['20', 'mH'], C: ['2', 'µF'] } }).Q).toBeCloseTo(0.3, 3);
  });

  it('a 4-pole, 60 Hz motor turns at 1800 rpm; at 1750 the slip is 2.78% and the rotor sees 1.67 Hz', () => {
    expect(work('motor', 'sync', { find: 'Ns', given: { f: '60', P: '4' } }).Ns).toBeCloseTo(1800);
    expect(work('motor', 'sync', { find: 'P', given: { f: '60', Ns: '1200' } }).P).toBeCloseTo(6);
    expect(work('motor', 'slip', { find: 's', given: { Ns: '1800', N: '1750' } }).s).toBeCloseTo(2.778, 3);
    expect(work('motor', 'rotor', { find: 'fr', given: { s: '2.778', f: '60' } }).fr).toBeCloseTo(1.667, 2);
  });
  it('10 hp at 1750 rpm is 30 lb·ft', () => {
    expect(work('motor', 'torque', { find: 'T', system: 'en', given: { P: '10', N: '1750' } }).T).toBeCloseTo(30.01, 1);
  });

  it('240 V at no load and 230 V loaded is 4.35% regulation', () => {
    expect(work('transformer', 'regulation', { find: 'VR', given: { Vnl: '240', Vfl: '230' } }).VR).toBeCloseTo(4.348, 2);
  });
  it('a 10:1 transformer: 240 V from 2400 V, and 8 Ω looks like 800 Ω', () => {
    expect(work('transformer', 'turns', { find: 'Vs', given: { Vp: ['2400', 'V'], Np: '1000', Ns: '100' } }).Vs).toBeCloseTo(240);
    expect(work('transformer', 'referred', { find: 'Zp', given: { Zs: '8', a: '10' } }).Zp).toBeCloseTo(800);
  });
  it('a transformer is at its best where copper loss equals core loss', () => {
    // 10 kVA, 100 W core, 400 W copper: best at half load, 5000/(5000+200) at unity.
    const r = work('transformer', 'efficiency', { given: { S: ['10', 'kVA'], pf: '1', x: '50', Pi: ['100', 'W'], Pc: ['400', 'W'] } });
    expect(r.eff).toBeCloseTo(96.154, 2);
    expect(r.xm).toBeCloseTo(50);
  });

  it('0.1 pu on 100 MVA is 0.05 on 50; on half the voltage, four times; 230 kV and 100 MVA is 529 Ω and 251 A', () => {
    const old = { Zo: '0.1', So: '100', Vo: '230' };
    expect(work('perunit', 'change', { find: 'Zn', given: { ...old, Sn: '50', Vn: '230' } }).Zn).toBeCloseTo(0.05);
    expect(work('perunit', 'change', { find: 'Zn', given: { ...old, Sn: '100', Vn: '115' } }).Zn).toBeCloseTo(0.4);
    expect(work('perunit', 'ohms', { find: 'Zr', given: { Zp: '0.1', V: '230', S: '100' } }).Zr).toBeCloseTo(52.9);
    const b = work('perunit', 'bases', { given: { S: '100', V: '230' } });
    expect(b.Zb).toBeCloseTo(529);
    expect(b.Ib).toBeCloseTo(251.02, 1);
  });
  it('480 V, 100 A at 0.8: 83.1 kVA, 66.5 kW, 49.9 kVAR, and the phase values each way', () => {
    const y = work('threephase', 'wye', { given: { VL: '480', IL: '100', pf: '0.8' } });
    expect([y.S, y.P, y.Q, y.Vp, y.Ip].map((x) => +x.toFixed(3))).toEqual([83.138, 66.511, 49.883, 277.128, 100]);
    const d = work('threephase', 'delta', { given: { VL: '480', IL: '100', pf: '0.8' } });
    expect([d.Vp, d.Ip].map((x) => +x.toFixed(3))).toEqual([480, 57.735]);
    expect(work('threephase', 'wye', { given: { VL: '480', IL: '100', pf: '1.5' } }).problem).toMatch(/0 to 1/);
    expect(work('threephase', 'wye', { given: { VL: '480', IL: '100', pf: '0' } }).P).toBe(0);
  });
  it('4 kW from 0.8 to 0.95 lagging on 120 V, 60 Hz takes 1685 VAR, 310.5 µF', () => {
    const r = work('pfcorrection', 'capacitor', { given: { P: ['4', 'kW'], a: '0.8', b: '0.95', V: ['120', 'V'], f: '60' }, inUnit: { Qc: 'VAR', C: 'µF' } });
    expect(Math.abs(r.Qc - 1685.6)).toBeLessThan(1);
    expect(r.C).toBeCloseTo(310.5, 0);
  });

  it('24 A over 160 ft of 10 AWG copper drops 9.54 V', () => {
    expect(work('voltagedrop', 'single', { find: 'Vd', system: 'en', given: { r: '12.9', I: '24', L: '160', A: '10380' } }).Vd).toBeCloseTo(9.54, 1);
  });

  it('the 10%, 10-year row of the interest tables', () => {
    const r = work('annuity', 'factors', { given: { i: '10', n: '10' } });
    expect(r.FP).toBeCloseTo(2.5937, 4);
    expect(r.PF).toBeCloseTo(0.3855, 4);
    expect(r.FA).toBeCloseTo(15.9374, 4);
    expect(r.AF).toBeCloseTo(0.0627, 4);
    expect(r.PA).toBeCloseTo(6.1446, 4);
    expect(r.AP).toBeCloseTo(0.1627, 4);
  });
  it('12% compounded monthly is 12.68% effective', () => {
    expect(work('interest', 'effective', { find: 'ER', given: { r: '12', m: '12' } }).ER).toBeCloseTo(12.6825, 3);
  });

  it('a 120 m³ room of air at 100 kPa and 25 °C holds 140.3 kg', () => {
    expect(work('gas', 'law', { find: 'm', given: { P: ['100', 'kPa'], V: '120', R: '0.287', T: ['25', '°C'] } }).m).toBeCloseTo(140.3, 0); // the book rounds 25 °C to 298 K
  });
  it('a pound of air at 14.7 psia and 70 °F fills 13.35 ft³', () => {
    expect(work('gas', 'law', { find: 'V', system: 'en', given: { P: ['14.7', 'psi'], m: '1', R: '53.34', T: ['70', '°F'] } }).V).toBeCloseTo(13.35, 1);
  });
  it('a tyre at 310 kPa absolute warming from 25 to 50 °C reaches 336 kPa', () => {
    expect(work('gas', 'states', { find: 'P2', given: { P1: ['310', 'kPa'], V1: '1', T1: ['25', '°C'], V2: '1', T2: ['50', '°C'] } }).P2).toBeCloseTo(336, 0);
  });
  it('squeezing 0.4 m³ at 100 kPa to 0.1 m³ at constant temperature takes 55.5 kJ', () => {
    expect(work('gasprocess', 'isothermal', { given: { P1: ['100', 'kPa'], V1: '0.4', V2: '0.1' } }).W).toBeCloseTo(-55.45, 1);
  });

  it('water at 1 m/s in a 100 mm pipe is Re 100 000, turbulent', () => {
    const eq = eqOf('pipeflow', 'reynolds');
    expect(work('pipeflow', 'reynolds', { find: 'Re', given: { v: '1', D: ['100', 'mm'], nu: ['1', 'cSt'] } }).Re).toBeCloseTo(100000, 0);
    expect(eq.say({ Re: 1500 })).toMatch(/^Laminar/);
    expect(eq.say({ Re: 3000 })).toMatch(/^In between/);
    expect(eq.say({ Re: 1e5 })).toMatch(/^Turbulent/);
  });
  it('f 0.02, 1000 m of 300 mm pipe at 2 m/s loses 13.6 m', () => {
    expect(work('pipeflow', 'headloss', { find: 'h', given: { f: '0.02', L: '1000', D: ['300', 'mm'], v: '2' } }).h).toBeCloseTo(13.59, 1);
  });
  it('water from a 5 m tank leaves at 9.9 m/s; 400 kPa lifts it 40.8 m', () => {
    const still = { P1: '0', v1: '0', z1: '5', P2: '0', z2: '0', hL: '0' };
    expect(work('bernoulli', 'energy', { find: 'v2', given: still }).v2).toBeCloseTo(9.9, 1);
    expect(work('bernoulli', 'energy', { find: 'z2', given: { ...still, P1: ['400', 'kPa'], z1: '0', v2: '0' } }).z2).toBeCloseTo(40.8, 1);
  });

  it('50 kN on 500 mm² is 100 MPa, and stretches 2 m of steel 1 mm', () => {
    expect(work('stress', 'normal', { find: 's', given: { P: ['50', 'kN'], A: '500' } }).s).toBeCloseTo(100);
    expect(work('stress', 'stretch', { find: 'd', given: { P: ['50', 'kN'], A: '500', L: ['2', 'm'], E: ['200', 'GPa'] } }).d).toBeCloseTo(1);
  });
  it('steel held still through 40 °C takes 93.6 MPa; 1 kN·m on a 50 mm shaft is 40.7 MPa', () => {
    expect(work('stress', 'heat', { find: 's', given: { E: ['200', 'GPa'], a: '11.7e-6', dT: '40' } }).s).toBeCloseTo(93.6, 1);
    expect(work('stress', 'shaft', { find: 't', given: { T: ['1', 'kN·m'], d: ['50', 'mm'] } }).t).toBeCloseTo(40.74, 1);
  });

  it('cooling pulls a held bar and shortens a free one', () => {
    expect(work('stress', 'heat', { find: 's', given: { E: ['200', 'GPa'], a: '11.7e-6', dT: '-40' } }).s).toBeCloseTo(-93.6, 1);
    expect(work('stress', 'expand', { find: 'd', given: { a: '11.7e-6', L: ['2', 'm'], dT: '-40' } }).d).toBeCloseTo(-0.936, 3);
  });

  it('the four beams on every formula sheet', () => {
    const point = { P: '10', L: '4', E: ['200', 'GPa'], I: ['1e7', 'mm⁴'] };
    const mid = work('beam', 'midpoint', { given: point });
    expect([mid.V, mid.M, mid.d].map((x) => +x.toFixed(3))).toEqual([5, 10, 6.667]);
    const spread = { w: '10', L: '4', E: ['200', 'GPa'], I: ['1e7', 'mm⁴'] };
    const udl = work('beam', 'uniform', { given: spread });
    expect([udl.V, udl.M, udl.d].map((x) => +x.toFixed(3))).toEqual([20, 20, 16.667]);
    const tip = work('beam', 'tip', { given: point });
    expect([tip.V, tip.M, tip.d].map((x) => +x.toFixed(2))).toEqual([10, 40, 106.67]);
    const shelf = work('beam', 'shelf', { given: spread });
    expect([shelf.V, shelf.M, shelf.d].map((x) => +x.toFixed(0))).toEqual([40, 80, 160]);
  });
});

describe('every equation', () => {
  it.each(everyEquation)('%s opens on a finished example, with real units', (_, eq) => {
    for (const system of eq.systems ? ['si', 'en'] : ['si']) {
      const got = answer(eq, startOf(eq, system));
      expect(got.problem || got.waiting || null).toBe(null);
      for (const v of [...eq.vars, ...(eq.outs || [])].filter((x) => x.cat)) {
        for (const unit of [v.base, v.show].filter(Boolean)) {
          expect(unitIn(categoryById(v.cat), typeof unit === 'object' ? unit[system] : unit), `${v.k}`).toBeTruthy();
        }
      }
      for (const o of got.outs) {
        expect(o.working, o.k).not.toMatch(/NaN|undefined|\{|\*/);
        // What goes to the calculator comes out as the same number there.
        const there = evaluate(o.sum).value;
        expect(Math.abs(there - got.values[o.k]), o.sum).toBeLessThanOrEqual(1e-6 * Math.abs(there));
      }
    }
  });

  // Whatever way round it's asked, the same numbers come back: this catches a formula turned round wrongly.
  it.each(everyEquation.filter(([, eq]) => eq.forms))('%s agrees with itself whichever value is asked for', (_, eq) => {
    for (const system of eq.systems ? ['si', 'en'] : ['si']) {
      const start = startOf(eq, system);
      const first = answer(eq, start).outs[0];
      const full = { ...start, text: { ...start.text, [first.k]: String(first.value) } };
      for (const v of findable(eq)) {
        const got = answer(eq, { ...full, find: v.k });
        expect(got.outs, `${system} ${v.k}: ${got.problem || got.waiting}`).toBeTruthy();
        const was = v.k === first.k ? first.value : evaluate(start.text[v.k]).value;
        // Against its own size, so a small one like α can't be wrong and pass.
        expect(Math.abs(got.outs[0].value - was), `${system} ${v.k}`).toBeLessThanOrEqual(1e-6 * (Math.abs(was) || 1));
      }
    }
  });

  // And in SI against English, each way round: a wrong constant agrees with itself.
  it.each(everyEquation.filter(([, eq]) => eq.systems && eq.forms))('%s finds each value the same in both systems', (_, eq) => {
    const start = startOf(eq);
    const first = answer(eq, start).outs[0];
    const full = { ...start, text: { ...start.text, [first.k]: String(first.value) } };
    for (const v of findable(eq)) {
      const si = { ...full, find: v.k };
      const a = answer(eq, si).outs[0];
      const b = answer(eq, switchSystem(eq, si, 'en')).outs[0];
      const back = v.cat ? convert(v.cat, b.value, b.unit, a.unit) : v.across ? v.across.si(b.value) : b.value;
      expect(Math.abs(back - a.value), v.k).toBeLessThanOrEqual(0.005 * (Math.abs(a.value) || 1));
    }
  });

  it.each(everyEquation.filter(([, eq]) => eq.systems))('%s gives the same answer in SI and in English units', (_, eq) => {
    const si = startOf(eq);
    const en = switchSystem(eq, si, 'en');
    const a = answer(eq, si).outs;
    const b = answer(eq, en).outs;
    a.forEach((o, i) => {
      const back = o.cat ? convert(o.cat, b[i].value, b[i].unit, o.unit) : b[i].value;
      if (o.cat) expect(Math.abs(back - o.value) / Math.abs(o.value), o.k).toBeLessThan(0.001);
    });
  });
});

describe('the list of tools', () => {
  it('has words for the cases a student would stop at', () => {
    const say = (tool, id, ...args) => eqOf(tool, id).say(...args);
    expect(say('gasprocess', 'isobaric', { W: 0 })).toMatch(/^No work/);
    expect(say('motor', 'sync', { P: 4.114 }, 'P')).toMatch(/Poles come in pairs/);
    expect(say('motor', 'sync', { P: 4.0000000001 }, 'P')).toBe(null);
    expect(say('bernoulli', 'energy', { hL: -2 })).toMatch(/pump/);
    // Interest of 1000 on a payment of 1000 never pays anything off, and the words have to fit that too.
    expect(work('annuity', 'present', { find: 'n', given: { P: '10000', A: '1000', i: '10' } }).problem).toMatch(/only covers the interest, or less/);
  });

  it('has an icon, a group and a real board topic for each, and an equation for each new one', () => {
    const topics = Object.entries(BOARD_GROUPS).flatMap(([subject, groups]) => groups.flatMap((g) => g.topics.map((t) => `${subject}/${t}`)));
    for (const t of TOOLS) {
      expect(TOOL_ICONS[t.id], t.id).toBeTruthy();
      expect(TOOL_GROUPS.some((g) => g.id === t.group), t.id).toBe(true);
      if (t.topic) expect(topics).toContain(`${t.subject}/${t.topic}`);
    }
    for (const id of Object.keys(EQUATION_TOOLS)) expect(TOOLS.some((t) => t.id === id), id).toBe(true);
    for (const g of TOOL_GROUPS) expect(TOOLS.some((t) => t.group === g.id), g.id).toBe(true);
  });
});
