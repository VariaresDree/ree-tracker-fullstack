// Every moving drawing in every lesson (2026-12-26), swept: each setting of its sliders
// draws, with words and numbers that make sense; every question can be answered with the
// sliders, and none is answered before they're touched. Then each one's own numbers
// against the answers worked out in its lesson.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import LessonFigure from './figures/LessonFigure';
import { leanOf, handsAt, num, settle, startOf, stopsOf, withUnit } from './figures/moving';
import { FIGURE_TYPES } from './figures/figureMath';
import { catchUpAt, cramer, doneAt, mixed, rootsOf, wholeAnswers } from './moves/algebra';
import { bridgeAt, meshPair, ring, series60, sideBySide, superMesh, twoNodes, wyeOf } from './moves/electric-circuits-1';
import * as ec2 from './moves/electric-circuits-2';
import * as m1 from './moves/electrical-machinery-1';
import * as m2 from './moves/electrical-machinery-2';
import * as sid from './moves/electrical-system-illumination-design';
import * as tr from './moves/electrical-transient-analysis';
import * as elx from './moves/electronics-1-and-2';
import * as em from './moves/electromagnetism';
import * as fb from './moves/feedback-control-systems';
import * as am from './moves/fundamentals-of-electronic-communications';
import * as ie from './moves/industrial-electronics';
import * as ins from './moves/instrumentation-control';
import * as pp from './moves/power-plant-engineering';
import * as psa from './moves/power-system-analysis';
import * as prot from './moves/power-system-protection';
import * as qe from './moves/quantities-units-constants-ee';
import * as dist from './moves/distribution-systems-substation-design';
import * as app from './moves/electrical-apparatus-devices';
import * as mech from './moves/engineering-mechanics';
import * as env from './moves/environmental-science-engineering';
import * as flu from './moves/fluid-mechanics';
import * as mat from './moves/material-science';
import * as phy from './moves/physics-for-engineers';
import * as res from './moves/research-methods';
import * as tech from './moves/technopreneurship-project-management';
import * as osh from './moves/basic-occupational-safety-health';
import * as th from './moves/basic-thermodynamics';
import * as chem from './moves/chemistry-for-engineers';
import * as laws from './moves/ee-laws-codes-professional-ethics';
import * as std from './moves/electrical-standards-practices';
import * as eco from './moves/engineering-economics';
import * as aem from './moves/advanced-engineering-mathematics';
import * as ana from './moves/analytic-geometry';
import * as c1 from './moves/calculus-1';
import * as cx from './moves/complex-numbers';
import * as de from './moves/differential-equations';
import * as eda from './moves/engineering-data-analytics';
import * as mmw from './moves/math-in-the-modern-world';
import * as nm from './moves/numerical-methods-analysis';
import * as ps from './moves/probability-statistics';
import * as sg from './moves/solid-geometry';
import * as solids from './moves/fundamentals-of-deformable-bodies';

const LESSONS = import.meta.glob('./content/*/*.js', { import: 'default', eager: true });
const moving = Object.entries(LESSONS).flatMap(([file, lesson]) => lesson.subtopics.flatMap((s) => (s.body || [])
  .filter((b) => typeof b !== 'string' && b.move).map((figure, i) => ({ where: `${file.split('/').pop()} › ${s.name} ${i + 1}`, figure }))));

// Every setting when there are few enough, else a spread of them that keeps the ends.
function settings(controls, most) {
  let all = [{}];
  for (const c of controls) {
    let stops = stopsOf(c);
    const room = Math.max(2, Math.floor(most ** (1 / controls.length)));
    if (stops.length > room) stops = Array.from({ length: room }, (_, i) => stops[Math.round((i * (stops.length - 1)) / (room - 1))]);
    all = all.flatMap((v) => stops.map((x) => ({ ...v, [c.id]: x })));
  }
  return all;
}
const everySetting = (controls) => controls.reduce((all, c) => all.flatMap((v) => stopsOf(c).map((x) => ({ ...v, [c.id]: x }))), [{}]);
const draw = (figure, values) => {
  const spec = { ...figure, move: undefined };
  return renderToStaticMarkup(createElement(LessonFigure, { ...spec, ...figure.move.at(values, spec) }));
};
const NONSENSE = /NaN|undefined|Infinity|\[object|null/;

describe('every topic', () => {
  it('has a drawing to move', () => {
    expect(Object.keys(LESSONS)).toHaveLength(50);
    const without = Object.entries(LESSONS).filter(([, l]) => !l.subtopics.some((s) => (s.body || []).some((b) => b.move))).map(([file]) => file);
    expect(without).toEqual([]);
  });
});

describe('the pilot', () => {
  it('gives every subtopic of both topics a drawing to move', () => {
    for (const file of ['./content/mathematics/algebra.js', './content/ee/electric-circuits-1.js']) {
      for (const s of LESSONS[file].subtopics) expect((s.body || []).some((b) => b.move), `${file} › ${s.name}`).toBe(true);
    }
  });
});

describe.each(moving)('$where', ({ figure }) => {
  const { move, type } = figure;

  it('is set up: a known kind, one to three sliders that start on a stop of their own', () => {
    expect(FIGURE_TYPES).toContain(type);
    expect(move.controls.length).toBeGreaterThan(0);
    expect(move.controls.length).toBeLessThanOrEqual(3);
    for (const c of move.controls) {
      expect(stopsOf(c), c.id).toContain(c.start);
      expect(c.label.length, c.id).toBeLessThanOrEqual(40);
    }
    expect(move.read(startOf(move)).length).toBeLessThanOrEqual(4);
  });

  it('draws at every setting, with words that make sense', () => {
    for (const values of settings(move.controls, 220)) {
      const at = JSON.stringify(values);
      const svg = draw(figure, values);
      expect(svg, at).toMatch(/^<svg/);
      expect(svg, at).not.toMatch(NONSENSE);
      expect(svg, at).not.toMatch(/(fill|stroke)="#/);
      for (const [label, text] of move.read(values)) {
        expect(`${label}: ${text}`, at).not.toMatch(NONSENSE);
        expect(String(text).trim(), at).not.toBe('');
      }
      for (const c of move.controls) expect(withUnit(c, values[c.id]), at).not.toMatch(NONSENSE);
    }
  });

  // The text, the caption and the worked example are about the drawing as the lesson wrote it.
  it('opens on what the lesson drew', () => {
    const now = { ...figure, ...move.at(startOf(move), figure) };
    if (type === 'plot') {
      const [y0, y1] = figure.y || [0, Math.max(...figure.series.flatMap((s) => (s.points ? s.points.map((p) => p[1]) : [s.f(figure.x[1])])))];
      const [a, b] = figure.x;
      const xs = Array.from({ length: 23 }, (_, i) => (figure.logX ? a * (b / a) ** ((i + 0.5) / 23) : a + ((i + 0.5) * (b - a)) / 23));
      const valueOf = (s, x) => {
        if (s.f) return s.f(x);
        const i = s.points.findIndex((p, k) => k > 0 && s.points[k - 1][0] <= x && p[0] >= x && p[0] > s.points[k - 1][0]);
        if (i < 0) return null;
        const [[xa, ya], [xb, yb]] = [s.points[i - 1], s.points[i]];
        return ya + ((yb - ya) * (x - xa)) / (xb - xa);
      };
      const clip = (v) => Math.max(y0, Math.min(y1, v));
      for (const was of figure.series.filter((s) => s.f)) {
        const same = now.series.some((s) => !s.dots && xs.every((x) => { const v = valueOf(s, x); return v === null || Math.abs(clip(v) - clip(was.f(x))) < 0.02 * (y1 - y0); }) && xs.some((x) => valueOf(s, x) !== null));
        expect(same, `no curve like the lesson's “${was.label || figure.caption}”`).toBe(true);
      }
    }
    if (type === 'phasor') {
      const longest = Math.max(...figure.vectors.map((v) => v.mag));
      expect(now.vectors).toHaveLength(figure.vectors.length);
      figure.vectors.forEach((v, i) => {
        expect(Math.abs(now.vectors[i].mag - v.mag), `vector ${i + 1}`).toBeLessThan(0.01 * longest);
        expect(Math.abs(Math.cos(((now.vectors[i].angle - v.angle) * Math.PI) / 180) - 1), `vector ${i + 1}`).toBeLessThan(1e-3);
      });
    }
  });

  it('asks only what the sliders can answer, and nothing already answered', () => {
    const all = everySetting(move.controls);
    for (const t of move.tasks) {
      expect(t.done(startOf(move)), `already done: ${t.ask}`).toBe(false);
      expect(all.some((v) => t.done(v)), `can't be done: ${t.ask}`).toBe(true);
      expect(t.why.length, t.ask).toBeGreaterThan(20);
      for (const words of [t.ask, t.why]) expect(words).not.toMatch(/[_$\\]/);
    }
  });
});

describe('the arithmetic is the lesson’s', () => {
  const near = (a, b, places = 2) => expect(a).toBeCloseTo(b, places);

  it('Algebra', () => {
    expect(rootsOf({ a: 2, b: -7, c: 3 }).real).toEqual([0.5, 3]);
    const { D, Dx, Dy } = cramer({ a: 1, b: -1, c: -1 });
    expect([Dx / D, Dy / D]).toEqual([1, 2]);
    expect(mixed({ V: 15, C: 50 }).strength).toBe(30);
    near(doneAt({ A: 6, B: 3, wait: 2 }), 10 / 3, 9);
    expect(doneAt({ A: 3, B: 5, wait: 5 })).toBe(3); // finished before B arrives
    expect(catchUpAt({ slow: 40, fast: 60, wait: 1 })).toBe(3);
    expect(wholeAnswers({ a: 5, b: 10, c: 100 })).toHaveLength(9); // the coins of the worked example
    expect(wholeAnswers({ a: 17, b: 23, c: 500 }).every(([x, y]) => 17 * x + 23 * y === 500)).toBe(true);
    near(handsAt(3, 180 / 11).angle, 0, 9);
    near(handsAt(3, 540 / 11).angle, 180, 9);
    expect(handsAt(12, 0).angle).toBe(0);
    expect(leanOf({ length: 2, pivot: 0.5, left: 300, right: 100 })).toBe(0);
    expect(leanOf({ length: 2, pivot: 0.5, left: 300, right: 40 })).toBeLessThan(0);
  });

  it('Electric Circuits 1', () => {
    near(twoNodes({ E: 12, I: 1 }).a, 7.74);
    near(twoNodes({ E: 12, I: 1 }).b, 7.16);
    near(twoNodes({ E: 12, I: 0 }).b, 4.65);
    near(twoNodes({ E: 0, I: 1 }).b, 2.52);
    near(meshPair({ E1: 10, E2: 5 }).i1, 1.923, 3);
    near(meshPair({ E1: 10, E2: 5 }).i2, 0.385, 3);
    near(superMesh({ E: 20, I: 2 }).i1, 0.333, 3);
    near(superMesh({ E: 20, I: 2 }).i2, 2.333, 3);
    const y = wyeOf({ ab: 10, bc: 20, ca: 30 });
    near(y.a, 5); near(y.b, 3.33); near(y.c, 10);
    const { c, d, i5 } = bridgeAt({ R3: 20, R4: 10 });
    near((30 - c) / 10 + (30 - d) / 20, 2.143, 3); // the source current of the worked example
    near((30 - c) / 10, c / 20 + i5, 9);
    near((30 - d) / 20 + i5, d / 10, 9);
    const s = series60({ f: 60, R: 10, L: 50 });
    near(s.Z, 21.34); near(s.lag, 62.05); near(s.I * 10, 46.9, 1); near(s.I * s.X, 88.3, 1);
    expect(sideBySide({ XL: 12, XC: 6 })).toBe(-12);
    near(120 / Math.hypot(8, 12), 8.32);
    // The three curves the lesson draws.
    near(ring(0.4)(3), (Math.exp(-0.6) * Math.sin(Math.sqrt(0.96) * 3)) / Math.sqrt(0.96), 9);
    near(ring(2)(3), 3 * Math.exp(-3), 9);
    near(ring(5)(3), (Math.exp(-7.5) * Math.sinh(Math.sqrt(5.25) * 3)) / Math.sqrt(5.25), 9);
  });

  // The figures in each lesson's captions, and the ones quoted when a question is answered.
  it('EE', () => {
    near(100 / ec2.corrected({ pf: 0.7, QC: 69.15 }).S2, 0.95);
    near(ec2.corrected({ pf: 0.7, QC: 135 }).Q2, -ec2.corrected({ pf: 0.7, QC: 69.15 }).Q2, 0);
    near(ec2.tuned({ R: 10, C: 10 }).w0, 1000, 6); near(ec2.tuned({ R: 10, C: 10 }).band, 100, 6);
    near(m1.efficiencyAt({ core: 180, copper: 651, pf: 0.8 }, Math.sqrt(180 / 651)), 98.3, 1);
    near(m1.seriesSpeed(0.1), 3.16);
    near(m2.torqueAt(1, { V: 460, R2: 0.25 }), 252, 0); near(m2.peakOf({ V: 460, R2: 0.25 }).torque, 450, 0); near(1800 * (1 - m2.peakOf({ V: 460, R2: 0.25 }).slip), 1326, 0);
    near(m2.peakOf({ V: 322, R2: 0.25 }).torque / m2.peakOf({ V: 460, R2: 0.25 }).torque, 0.49, 6);
    near(m2.pullOut(2800), 4.032, 3); near(m2.pullOut(2800) * Math.sin((25 * Math.PI) / 180), 1.7);
    near(sid.dropAt({ k: 4, far: 10 }, 100), 10, 6); near(sid.dropAt({ k: 4, far: 0 }, 100), 6, 6);
    near(tr.overshootOf(0.2), 52.7, 1); near(tr.stepOf(0.999999)(3), tr.stepOf(1)(3), 4); near(tr.stepOf(1.000001)(3), tr.stepOf(1)(3), 4);
    near(elx.biasPoint({ ib: 15.04, R: 4.3 }).ic, 1.805, 3); near(elx.biasPoint({ ib: 15.04, R: 4.3 }).vce, 7.239);
    near(em.coulomb({ q1: 2, q2: 3, d: 0.3 }), 0.599, 3); near(em.coulomb({ q1: 2, q2: 3, d: 0.15 }), 2.4); near(em.coulomb({ q1: 4, q2: 6, d: 0.6 }), 0.599, 3);
    const s = fb.specsOf({ z: 0.5, w: 4 });
    near(s.over, 16.3, 1); near(s.peak, 0.907, 3); near(s.settle, 2, 9); near(fb.secondOrder({ z: 0.5, w: 4 })(s.peak), 1.163, 3);
    near(am.sidebandShare(1), 33.33); near(ie.full(60), 0.5, 9); near(ie.semi(60), 0.75, 9);
    expect(ins.aliasOf({ f: 900, fs: 1000 })).toBe(-100);
    expect(pp.evenHours({ F: 9000, p: 8 })).toBe(1200); near(pp.evenHours({ F: 9000, p: 12 }), 666.7, 1);
    const a = psa.equalAreas({ Pm: 1, Pmax: 2 });
    near(a.start, 30, 6); near(a.critical, 79.56); near(a.most, 150, 6);
    near(psa.cheapest(500).lambda, 10.2, 6); near(psa.cheapest(500).P1, 275, 6); near(psa.cheapest(600).lambda, 10.68, 6); near(psa.cheapest(600).P1, 335, 6);
    near(0.01 * (300 - 335) ** 2, 12.25, 9);
    const cost = (P1, P2) => 8 * P1 + 0.004 * P1 * P1 + 7.5 * P2 + 0.006 * P2 * P2;
    near(cost(300, 300) - cost(335, 265), 12.25, 6); // what the drawing says an even share costs, the long way
    near(prot.margins({ tms: 0.2, I: 4000 }).up, 0.72); near(prot.margins({ tms: 0.2, I: 4000 }).down, 0.3);
    near(qe.windingAt({ t: 70.9, T: 234.5 }), 0.6, 4); near(dist.savedShare({ q: 750, Q: 1500 }), 0.75, 9); near(dist.savedShare({ q: 3000, Q: 1500 }), 0, 9);
    near(app.stressAt({ r: 0.6, R: 1.6 }, 0.6), 18.7, 1); near(app.stressAt({ r: 0.6, R: 1.6 }, 1.6), 7, 1);
  });

  it('ESAS', () => {
    const f = mech.flight({ v: 20, a: 35, h: 15 });
    near(f.out, 53.6, 1); near(f.t, 3.27); near(f.top, 21.7, 1);
    const farthest = Array.from({ length: 801 }, (_, i) => i / 10).reduce((best, x) => (mech.flight({ v: 20, a: x, h: 15 }).out > mech.flight({ v: 20, a: best, h: 15 }).out ? x : best), 0);
    near(farthest, 37, 0);
    near(env.worst({ L0: 20, k2: 0.5 }).days, 2.65); near(env.worst({ L0: 20, k2: 0.5 }).oxygen, 3.3, 1);
    near(flu.reducerAt({ d: 150, Q: 0.1 }).dip, 1.53); near(flu.reducerAt({ d: 150, Q: 0.1 }).v2, 5.66);
    const m = solids.circleOf({ sx: 80, sy: -20, t: 30 });
    near(m.R, 58.3, 1); near(m.most, 88.3, 1); near(m.least, -28.3, 1);
    near(mat.along({ v: 0.4, Ef: 69 }), 29.6, 1); near(mat.across({ v: 0.4, Ef: 69 }), 5.5, 1);
    near(mat.along({ v: 0.4, Ef: 229 }) / mat.along({ v: 0.4, Ef: 69 }), 3.2, 1); near(mat.across({ v: 0.4, Ef: 229 }), 5.6, 1);
    near(phy.criticalOf(1.5), 41.8, 1); near(phy.criticalOf(2.4), 24.6, 1);
    near(res.slovinAt({ N: 1000, e: 5 }), 285.7, 1); near(res.slovinAt({ N: 20000, e: 5 }), 392.2, 1); expect(res.slovinAt({ N: 1000, e: 3 })).toBeGreaterThan(500);
    expect(tech.unitsToEven({ p: 50, v: 30, fc: 200000 })).toBe(10000); expect(tech.unitsToEven({ p: 40, v: 30, fc: 200000 })).toBe(20000);
    expect([osh.hoursAt(90), osh.hoursAt(95), osh.hoursAt(100), osh.doseOf({ L: 95, T: 8 })]).toEqual([8, 4, 2, 200]);
    near(th.carnot({ Th: 1000, Tc: 300 }), 70, 9); near(th.carnot({ Th: 1200, Tc: 300 }), 75, 9); near(th.carnot({ Th: 1000, Tc: 250 }), 75, 9);
    near(chem.cellVolts({ p: 0, T: 25 }) - chem.cellVolts({ p: 1, T: 25 }), 0.0296, 4);
    near(laws.averageOf({ math: 65, esas: 70, ee: 72.8 }), 70, 1); expect(laws.passes({ math: 55, esas: 65, ee: 82 })).toBe(true); expect(laws.passes({ math: 55, esas: 65, ee: 81 })).toBe(false); expect(laws.passes({ math: 49, esas: 90, ee: 90 })).toBe(false);
    near(3 / std.dropOf({ z: 5.2, I: 20 }, 1), 33, 0); near(3 / std.dropOf({ z: 3.3, I: 20 }, 1), 52, 0); near(3 / std.dropOf({ z: 2.875, I: 20 }, 1), 60, 6);
    near(eco.returnOf({ A: 30, n: 5 }), 15.24); near(eco.returnOf({ A: 30, n: 10 }), 27.3, 1);
  });

  it('Mathematics', () => {
    near(aem.sumTo(Math.PI / 26, 25), 1.179); // Gibbs: about 9% of a jump of 2
    near(ana.eccentricity({ a: 5, b: 3 }), 0.8, 9);
    expect([c1.boxVolume(2, 12), c1.boxVolume(4, 24)]).toEqual([128, 1024]);
    near(cx.angleOf({ x: -3, y: -4 }), 233.13);
    near(de.minutesTo40({ T5: 70, Ts: 25 }), 19.94);
    expect([eda.errorOf(64), eda.errorOf(16), eda.errorOf(100)]).toEqual([5, 10, 4]);
    expect(mmw.bestCorners({ p: 3, q: 5 })).toEqual({ profit: 36, at: [[2, 6]] });
    near(nm.trapezoids(4), 0.782794, 6); expect(Math.PI / 4 - nm.trapezoids(6)).toBeGreaterThan(0.001); expect(Math.abs(Math.PI / 4 - nm.simpson(4))).toBeLessThan(0.0001);
    near(Math.PI / 4 - nm.trapezoids(8), 0.00065, 5);
    near(ps.shareBetween({ lo: 60, hi: 85, sd: 10 }), 0.7745, 4); near(ps.shareBetween({ lo: 60, hi: 80, sd: 10 }), 0.6827, 4); near(ps.shareBetween({ lo: 50, hi: 90, sd: 10 }), 0.9545, 4);
    near(sg.canOf({ r: 4, V: 1000 }).best, 5.42); near(sg.canOf({ r: 5.42, V: 1000 }).area, 554, 0); near(sg.canOf({ r: 4.3, V: 1000 }).area / sg.canOf({ r: 5.42, V: 1000 }).area, 1.05);
  });
});

describe('moving.js', () => {
  it('keeps to the steps, without float noise', () => {
    expect(settle({ min: 0.1, max: 0.9, step: 0.05 }, 0.30000000000000004)).toBe(0.3);
    expect(settle({ min: -12, max: 30, step: 1 }, 99)).toBe(30);
    expect(stopsOf({ min: 1.2, max: 4, step: 0.2 })).toContain(3);
  });

  it('writes a number the way it is read', () => {
    expect([num(2), num(-0.5), num(1 / 3), num(-0.001), num(Infinity)]).toEqual(['2', '−0.5', '0.33', '0', '∞']);
  });
});
