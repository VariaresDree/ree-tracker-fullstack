import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { answersSaved, pickedFromAnswers, trackSave } from './answerSaves';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('answersSaved', () => {
  it('is nothing to wait for when no save is out', () => { expect(answersSaved()).toBeNull(); });

  it('waits for the save in progress, however it ends', async () => {
    for (const end of [(ok) => ok(), (_, fail) => fail(new Error('boom'))]) {
      let ok; let fail; const done = vi.fn();
      trackSave(new Promise((a, b) => { ok = a; fail = b; }));
      answersSaved().then(done);
      await vi.advanceTimersByTimeAsync(1000);
      expect(done).not.toHaveBeenCalled();
      end(ok, fail);
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toHaveBeenCalledTimes(1);
      expect(answersSaved()).toBeNull();
    }
  });

  it('gives up after 6 seconds: a slow save never blocks a screen', async () => {
    const done = vi.fn();
    trackSave(new Promise(() => {}));
    answersSaved().then(done);
    await vi.advanceTimersByTimeAsync(5999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
    trackSave(Promise.resolve());
    await vi.advanceTimersByTimeAsync(0);
  });
});

describe('pickedFromAnswers', () => {
  it('covers what is chosen or counted from answers, and nothing else', () => {
    for (const url of ['/api/user/today-loop', '/api/srs/due?limit=20', '/api/srs/summary', '/api/smart-drill?limit=10', '/api/user/mistakes', '/api/user/badges', '/api/user/daily-five', '/api/battles/nights/N1', '/api/assigned-exams', '/api/assigned-exams/x/questions']) expect(pickedFromAnswers(url), url).toBe(true);
    for (const url of ['/api/config/flags', '/api/analytics/dashboard/u', '/api/questions?limit=3', '/api/admin/assigned-exams']) expect(pickedFromAnswers(url), url).toBe(false);
  });
});
