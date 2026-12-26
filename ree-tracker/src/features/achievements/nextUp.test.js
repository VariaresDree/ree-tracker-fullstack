import { describe, it, expect } from 'vitest';
import { inGroup, leftLine, nextOf, nextUp, shareOf } from './nextUp';

const family = (id, count, level = 0, over = {}) => ({ id, name: id, group: 'skill', one: 'right answer', about: 'About', levels: [25, 150, 600, 2000], count, level, ...over });
const single = (id, level = 0) => ({ id, name: id, group: 'skill', one: 'time', about: 'Do the thing', levels: [1], single: true, count: level, level });

describe('leftLine', () => {
  it('says what is left, in the badge’s own unit', () => {
    expect(leftLine(family('ee', 18))).toBe('7 more right answers');
    expect(leftLine(family('ee', 149, 1))).toBe('1 more right answer');
    expect(leftLine(family('ee', 600, 3))).toBe('1,400 more right answers');
    expect(leftLine(family('ee', 2500, 4))).toBe('Every level reached');
    expect(leftLine(single('placed'))).toBe('Do the thing');
  });
  it('a run is reached in one go, so it says the run', () => {
    expect(leftLine(family('run', 5, 1, { best: true, one: 'day', levels: [3, 7, 14, 30] }))).toBe('Study 7 days in a row. Your best is 5');
  });
});

describe('nextUp', () => {
  it('is the three closest, already begun', () => {
    const got = nextUp([family('a', 5), family('b', 140, 1), family('c', 24), family('d', 0), family('done', 9000, 4), family('e', 300, 2)]);
    expect(got.map((b) => b.id)).toEqual(['c', 'b', 'e']);
  });
  it('starts a new learner on the first ones in the list', () => {
    expect(nextUp([family('ee', 0), family('esas', 0), single('placed'), family('z', 0)]).map((b) => b.id)).toEqual(['ee', 'esas', 'placed']);
  });
  it('puts what one sitting can earn ahead of the list, and leaves the road out', () => {
    expect(nextUp([{ ...family('road', 4, 1) }, family('ee', 0), family('esas', 3), single('first-lesson'), single('first-spark')]).map((b) => b.id)).toEqual(['esas', 'first-spark', 'first-lesson']);
  });
  it('a count that slipped after a level was kept stays between 0 and the next', () => {
    const b = family('topics', 3, 2, { levels: [1, 5, 15, 30] });
    expect(nextOf(b)).toBe(15);
    expect(shareOf(b)).toBeCloseTo(0.2);
  });
});

it('a group shows what is held first, the rest in the list’s order', () => {
  expect(inGroup([family('a', 0), family('b', 30, 1), { ...family('x', 9, 1), group: 'habit' }, single('c'), family('d', 700, 3)], 'skill').map((b) => b.id)).toEqual(['b', 'd', 'a', 'c']);
});
