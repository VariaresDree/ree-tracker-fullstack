import { describe, it, expect } from 'vitest';
import { adaptivePreset, easyStartPreset, quickReviewPreset, topicsPreset } from './presets';

describe('presets', () => {
  it('a set on several topics, or one', () => {
    expect(topicsPreset({ subject: 'EE', topics: ['Circuits', 'Machines'] })).toMatchObject({ studyMode: 'subject', subject: 'EE', subtopic: 'All', topics: ['Circuits', 'Machines'], source: 'library', count: 20 });
    expect(topicsPreset({ subject: 'EE', topics: ['Circuits'] })).toMatchObject({ studyMode: 'subtopic', subtopic: 'Circuits', topics: undefined });
  });

  it('clear the last session’s topics: a mixed set after a session on three topics drew only from those', () => {
    const last = { topics: ['Algebra', 'Trigonometry'], subtopicId: 's1' };
    for (const p of [quickReviewPreset(), adaptivePreset()]) expect({ ...last, ...p }).toMatchObject({ topics: undefined, subtopicId: null });
  });

  it('the easy start: five questions, on one subject or across all three', () => {
    expect(easyStartPreset('EE')).toMatchObject({ source: 'adaptive', subject: 'EE', count: 5 });
    expect(easyStartPreset()).toMatchObject({ source: 'library', subject: 'All', count: 5 });
  });
});
