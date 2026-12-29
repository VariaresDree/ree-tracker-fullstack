import { describe, it, expect } from 'vitest';
import { setupConfig, configForProfile, sittingKindLabel } from './profiles';

describe('setup config', () => {
  it('drops what a finished run leaves behind', () => {
    const leftover = { mode: 'subject', subject: 'EE', battleId: 'ABC123', fullBoard: { sessionId: 'b' }, source: 'retake', retakeQuestions: [{}], retake: {} };
    expect(setupConfig(leftover)).toEqual({ mode: 'subject', subject: 'EE', source: 'library' });
  });

  it('a profile picked after a battle or a board starts clean', () => {
    const next = configForProfile('prc_subject', { subject: 'EE', battleId: 'ABC123', fullBoard: { sessionId: 'b', sectionIndex: 2 } });
    expect(next.battleId).toBeUndefined();
    expect(next.fullBoard).toBeUndefined();
    expect(next).toMatchObject({ isPrcStandard: true, count: 100, subject: 'EE' });
  });

  it('names a sitting kind the way the formats are named', () => {
    expect(['blended', 'custom', 'full-board', 'subject', 'battle', 'retake', 'mistakes', 'placement', 'nope'].map(sittingKindLabel))
      .toEqual(['Mixed paper', 'Custom mock', 'Full PRC board', 'One subject (PRC clock)', 'Battle', 'Retake', 'Mistakes mock', 'Placement test', null]);
  });

  it('a short mock is a mixed sitting that isn’t the PRC one, and is named so', () => {
    expect(configForProfile('short', { mode: 'subject', subject: 'EE', count: 50 })).toMatchObject({ mode: 'blended', isPrcStandard: false, count: 30, subject: 'blended' });
    // Its own length is kept when the setup opens again.
    expect(configForProfile('short', { mode: 'blended', isPrcStandard: false, count: 50 }).count).toBe(50);
    expect(sittingKindLabel('blended', false)).toBe('Short mock');
    expect(sittingKindLabel('blended', true)).toBe('Mixed paper');
    expect(sittingKindLabel('blended')).toBe('Mixed paper'); // filed before it was said
  });

  it('only a custom mock keeps an AI source: the others draw from the bank', () => {
    const ai = { mode: 'subject', subject: 'EE', source: 'ai', cognitiveFocus: 'conceptual' };
    for (const id of ['short', 'prc_blended', 'prc_subject']) expect(configForProfile(id, ai)).toMatchObject({ source: 'library', cognitiveFocus: 'mixed' });
    expect(configForProfile('custom', ai).source).toBe('ai');
  });
});
