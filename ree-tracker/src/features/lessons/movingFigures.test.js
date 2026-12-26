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
