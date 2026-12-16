import { describe, it, expect } from 'vitest';
import { mergeByUid } from './rankingsPaging';

const u = (uid) => ({ uid });

describe('mergeByUid', () => {
  it('keeps order and drops uids already shown', () => {
    expect(mergeByUid([u('a1'), u('a2')], [u('a2'), u('a3')]).map((a) => a.uid)).toEqual(['a1', 'a2', 'a3']);
  });

  it('drops a uid repeated inside the new page', () => {
    expect(mergeByUid([u('a1')], [u('a2'), u('a2'), u('a3')]).map((a) => a.uid)).toEqual(['a1', 'a2', 'a3']);
  });
});
