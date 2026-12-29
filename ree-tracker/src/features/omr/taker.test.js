// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readSheet } from './pipeline';
import { numberFrom } from './taker';
import { makeSet, photoOfPage } from './__fixtures__/scenarios';

const read = (seed, side, opts = {}) => {
  const set = makeSet(seed, { count: 100 });
  const { img } = photoOfPage(set, 0, { seed, side, ...opts });
  const res = readSheet(img, { printId: set.printId, optionCounts: set.optionCounts });
  return res.ok ? res.taker : res.reason;
};

describe('the set letter and examinee number', () => {
  it('reads both on every paper, whichever way the phone is held', () => {
    for (let seed = 300; seed < 312; seed += 1) {
      const number = String((seed * 7654321) % 1000000).padStart(6, '0');
      const set = 'ABCD'[seed % 4];
      expect(read(seed, { set, number }), `seed ${seed}`).toEqual({ set, number, unclear: false });
    }
  }, 60_000);

  it('still does on a curled sheet and in poor light', () => {
    expect(read(320, { set: 'C', number: '104729' }, { curlMm: 2 })).toEqual({ set: 'C', number: '104729', unclear: false });
    expect(read(321, { set: 'D', number: '000012' }, { photo: { light: { gradient: 0.5, vignette: 0.35 }, noiseSigma: 6 } })).toEqual({ set: 'D', number: '000012', unclear: false });
  }, 30_000);

  it('reads nothing into boxes left empty, on a sheet full of answers or without one', () => {
    for (let seed = 330; seed < 336; seed += 1) expect(read(seed, {}), `seed ${seed}`).toEqual({ set: null, number: null, unclear: false });
    const set = makeSet(340, { count: 60, blankRate: 1 });
    const { img } = photoOfPage(set, 0, { seed: 340 });
    expect(readSheet(img, { printId: set.printId, optionCounts: set.optionCounts }).taker).toEqual({ set: null, number: null, unclear: false });
  }, 40_000);

  it('takes a short number, and never guesses at a gap or a place shaded twice', () => {
    expect(read(350, { number: ['4', '2'] })).toEqual({ set: null, number: '42', unclear: false });
    expect(read(351, { number: ['4', '', '2'] })).toEqual({ set: null, number: null, unclear: true });
    expect(read(352, { number: ['1', '2', '35', '4', '5', '6'] })).toEqual({ set: null, number: null, unclear: true });
    expect(numberFrom([{ status: 'single', choice: '7' }, { status: 'unsure', choice: '1' }])).toEqual({ number: null, unclear: true });
  }, 30_000);
});
