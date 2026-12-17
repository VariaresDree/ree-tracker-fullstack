import { describe, it, expect } from 'vitest';
import { nextExam } from './nextExam';

const set = (id, subject, sectionId, over = {}) => ({ id, title: id, subject, sectionId, topicId: null, sortOrder: 0, itemCount: 100, availability: 'open', mine: null, ...over });

describe('nextExam', () => {
  it('weekly exams first, then refreshers and preboards, in the reviewer’s order', () => {
    const items = [set('P1', 'EE', 'preboard'), set('R1', 'EE', 'refresher'), set('W10', 'EE', 'weekly-exam', { sortOrder: 2 }), set('W9', 'EE', 'weekly-exam', { sortOrder: 1 })];
    expect(nextExam(items).id).toBe('W9');
    expect(nextExam(items.slice(0, 2)).id).toBe('R1');
  });

  it('takes it from the subject asked for, else the one with the fewest taken, EE first on a tie', () => {
    const items = [set('M1', 'Mathematics', 'weekly-exam'), set('S1', 'ESAS', 'weekly-exam'), set('E1', 'EE', 'weekly-exam', { mine: { best: 60 } }), set('E2', 'EE', 'weekly-exam')];
    expect(nextExam(items, 'Mathematics').id).toBe('M1');
    expect(nextExam(items).id).toBe('S1');
    expect(nextExam([items[0], items[3]]).id).toBe('E2');
  });

  it('one closing soon comes before all', () => {
    const items = [set('E1', 'EE', 'weekly-exam'), set('M2', 'Mathematics', 'preboard', { closesAt: '2026-12-20T00:00:00Z' })];
    expect(nextExam(items, 'EE').id).toBe('M2');
  });

  it('never a topic’s set, one that is shut, or one already taken', () => {
    expect(nextExam([
      set('T', 'EE', 'test-or-evaluation'), set('C', 'EE', 'weekly-exam', { topicId: 't1' }),
      set('L', 'EE', 'weekly-exam', { availability: 'locked' }), set('D', 'EE', 'weekly-exam', { mine: { best: 90 } }),
    ])).toBeNull();
    expect(nextExam(null)).toBeNull();
  });
});
