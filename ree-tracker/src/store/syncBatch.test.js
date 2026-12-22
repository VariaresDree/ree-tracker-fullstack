import { describe, it, expect } from 'vitest';
import { nextBatch, practiceBatchDue, toWire } from './syncBatch';

const A = { sessionId: 'A', mode: 'ACTIVE_REVIEW', targetSubject: 'EE' };
const B = { sessionId: 'B', mode: 'BOARD_SIM', targetSubject: 'ESAS' };

describe('nextBatch', () => {
  const queue = [{ id: 'a1', ...A }, { id: 'b1', ...B }, { id: 'a2', ...A }];

  it('takes the oldest answer’s session, and only that session', () => {
    const batch = nextBatch(queue, B);
    expect(batch).toMatchObject(A);
    expect(batch.items.map((i) => i.id)).toEqual(['a1', 'a2']);
  });

  it('takes the next session once the first has gone', () => {
    const batch = nextBatch(queue.filter((a) => a.sessionId !== 'A'), A);
    expect(batch).toMatchObject(B);
    expect(batch.items.map((i) => i.id)).toEqual(['b1']);
  });

  it('answers from an older app version use the current session', () => {
    const batch = nextBatch([{ id: 'old' }, { id: 'a1', ...A }], B);
    expect(batch).toMatchObject(B);
    expect(batch.items.map((i) => i.id)).toEqual(['old']);
  });

  it('with no session at all, says so and falls back as before', () => {
    expect(nextBatch([{ id: 'old' }], { sessionId: null })).toMatchObject({ sessionId: null, mode: 'ACTIVE_REVIEW', targetSubject: 'BLENDED' });
  });

  it('stops at the cap, and an empty queue has nothing to send', () => {
    expect(nextBatch(queue, A, 1).items.map((i) => i.id)).toEqual(['a1']);
    expect(nextBatch([], A)).toBeNull();
  });
});

describe('toWire', () => {
  it('sends the answer without its session, under its own id', () => {
    const queued = { id: 'a1', questionId: 'q1', ...A };
    expect(toWire(queued)).toEqual({ id: 'a1', questionId: 'q1', clientAttemptId: 'a1' });
    expect(queued.sessionId).toBe('A');
  });
});

describe('practiceBatchDue', () => {
  const NOW = Date.parse('2026-12-22T04:00:00Z');
  const aged = (ms, n = 1) => Array.from({ length: n }, () => ({ createdAt: new Date(NOW - ms).toISOString() }));

  it('at 10 answers', () => {
    expect(practiceBatchDue(aged(1000, 9), NOW)).toBe(false);
    expect(practiceBatchDue(aged(1000, 10), NOW)).toBe(true);
  });

  it('or once the oldest has waited 5 minutes', () => {
    expect(practiceBatchDue(aged(299_000), NOW)).toBe(false);
    expect(practiceBatchDue(aged(300_000), NOW)).toBe(true);
  });

  it('a time it can’t read, or one ahead of the clock, never waits for good', () => {
    expect(practiceBatchDue([{}], NOW)).toBe(true);
    expect(practiceBatchDue([{ createdAt: 'nope' }], NOW)).toBe(true);
    expect(practiceBatchDue(aged(-3_600_000), NOW)).toBe(true);
  });

  it('nothing queued is never due', () => {
    expect(practiceBatchDue([], NOW)).toBe(false);
  });
});
