import { describe, expect, it } from 'vitest';
import { chance } from './chance';

describe('chance', () => {
  it.each([[0, '<1'], [0.0004, '<1'], [undefined, '<1'], [0.006, '1'], [0.17, '17'], [0.994, '99'], [0.9996, '>99'], [1, '>99']])('%s reads %s', (p, text) => {
    expect(chance(p)).toBe(text);
  });
});
