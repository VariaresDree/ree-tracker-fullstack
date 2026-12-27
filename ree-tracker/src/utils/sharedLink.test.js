import { describe, expect, it } from 'vitest';
import { sharedLinkOpens } from './sharedLink';

const opens = (path) => { const u = new URL(path, 'https://x.test'); return sharedLinkOpens(u); };

describe('sharedLinkOpens', () => {
  it('names what each shared link opens', () => {
    expect(opens('/battle-night/SUNDAY')).toBe('a battle night');
    expect(opens('/battle/ABC123')).toBe('a battle');
    expect(opens('/daily-five')).toBe('today’s five questions');
    expect(opens('/exams?tab=assigned&start=x1')).toBe('an exam from your reviewer');
  });

  it.each(['/', '/exams', '/exams?tab=assigned', '/battle/', '/battle-night/', '/library'])('says nothing for %s', (path) => {
    expect(opens(path)).toBeNull();
  });
});
