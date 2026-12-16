// Where a recommended fix goes (moved from the old Dashboard).
import { describe, it, expect, vi } from 'vitest';

const { routePrescription } = await import('./prescriptionRouting');

describe('routePrescription', () => {
  const run = (action, tos) => {
    const navigate = vi.fn();
    routePrescription(action, { navigate, tos });
    return navigate.mock.calls[0];
  };

  it('formula cards open the Library at that topic (a v1 action with no subject searches for it)', () => {
    expect(run({ type: 'FORMULA_CARDS', payload: { topic: 'Transformers', subject: 'EE' } }))
      .toEqual(['/library?tab=formulas', { state: { subject: 'EE', topic: 'Transformers', kind: 'formula' } }]);
    expect(run({ type: 'FORMULA_CARDS', payload: { topic: 'Transformers' } }))
      .toEqual(['/library?tab=formulas', { state: { search: 'Transformers', kind: 'formula' } }]);
  });

  it('reading opens the handouts', () => {
    expect(run({ type: 'READ', payload: { topic: 'Machines' } })).toEqual(['/library?tab=handouts']);
  });

  it('a blind spot starts a blind-spot drill on that topic', () => {
    const [to, { state }] = run({ type: 'BLIND_SPOT', payload: { topic: 'Protection', subject: 'EE', topicId: 't' } });
    expect(to).toBe('/practice');
    expect(state.preset).toMatchObject({ source: 'smart-drill', drillMode: 'blind-spot', drillTopicId: 't' });
  });

  it('due reviews start the review queue', () => {
    const [, { state }] = run({ type: 'SRS_DUE', payload: { count: 12 } });
    expect(state.preset).toMatchObject({ count: 12 });
  });

  it('an old topic-only action finds its subject through the TOS', () => {
    const [, { state }] = run({ type: 'SRS_REVIEW', payload: { topic: 'Algebra' } }, { Mathematics: ['Algebra'] });
    expect(state.preset).toMatchObject({ sessionMode: 'flashcard', studyMode: 'subtopic', subject: 'Mathematics', subtopic: 'Algebra' });
  });
});
