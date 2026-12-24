// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { clearDraft, draftMeta, hasDraft, readDraft, saveDraft } from './simDraft';

const put = (v) => localStorage.setItem('ree_sim_cache', typeof v === 'string' ? v : JSON.stringify(v));
beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('the mock saved on this device', () => {
  it('comes back as it was saved', () => {
    const draft = { config: { subject: 'EE' }, questions: [{ id: 'q1' }], answers: { 0: 'A' }, confidences: { 0: 'LOW' }, currentIndex: 3, endTime: 5_000_000, marked: [1] };
    saveDraft(draft);
    expect(hasDraft()).toBe(true);
    expect(readDraft()).toEqual(draft);
    clearDraft();
    expect(hasDraft()).toBe(false);
  });

  it('one from an older app, nested and with a countdown, comes back with a deadline', () => {
    put({ config: {}, session: { questions: [{ id: 'q1' }], answers: { 0: 'B' }, confidences: { 0: 'MED' }, timeRemaining: 60 } });
    expect(readDraft()).toMatchObject({ questions: [{ id: 'q1' }], answers: { 0: 'B' }, confidences: { 0: 'MED' }, currentIndex: 0, endTime: 1_060_000 });
    put({ config: {}, timeRemaining: 30 });
    expect(readDraft()).toMatchObject({ questions: [], answers: {}, endTime: 1_030_000 });
  });

  it('one that can’t be read throws for the resume, and is nothing to the setup', () => {
    put('{nope');
    expect(() => readDraft()).toThrow();
    expect(draftMeta()).toBeNull();
  });

  it('says what it is without loading it', () => {
    expect(draftMeta()).toBeNull();
    put({ config: { source: 'retake', fullBoard: { sessionId: 'b' } }, savedAt: 9 });
    expect(draftMeta()).toEqual({ fullBoard: { sessionId: 'b' }, source: 'retake', savedAt: 9 });
    put({});
    expect(draftMeta()).toEqual({ fullBoard: null, source: null, savedAt: null });
  });

  it('a full or blocked storage never stops the exam', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => { saveDraft({}); clearDraft(); }).not.toThrow();
  });
});
