import { describe, it, expect } from 'vitest';
import { MASTERY_BANDS } from '@ree/shared';
import { masteryWords, speedWords, wordFor, wordsFor } from './topicWords';

describe('masteryWords', () => {
  it('says what each word means, in answers right lately', () => {
    expect(masteryWords.map((w) => [w.key, w.label, w.range])).toEqual([
      ['mastered', 'Mastered', '80% and up'],
      ['proficient', 'Proficient', '67–79%'],
      ['developing', 'Developing', '54–66%'],
      ['novice', 'Building', 'under 54%'],
      ['started', 'Just started', 'under 5 answers'],
    ]);
    // The app's one definition of the bands, in its order.
    expect(masteryWords.slice(0, 4).map((w) => w.key)).toEqual(MASTERY_BANDS.map((b) => b.key));
    expect(masteryWords.every((w) => w.advice)).toBe(true);
  });
});

describe('speedWords', () => {
  it('reads against the subject’s own board pace', () => {
    expect(speedWords(180).map((w) => [w.label, w.range])).toEqual([
      ['Optimal speed', '180s or less'],
      ['Borderline', '181–210s'],
      ['Critical risk', 'over 210s'],
      ['No timing yet', 'not timed'],
    ]);
  });
});

describe('wordsFor', () => {
  // A 0% bar read "Developing" under a key that called it 54–66%.
  it('All time says its words are about lately', () => {
    expect(wordsFor('all').map((w) => w.range)).toEqual(['80% and up lately', '67–79% lately', '54–66% lately', 'under 54% lately', 'under 5 answers']);
    expect(wordFor({ band: 'developing' }, 'all').said).toBe('Developing lately');
    expect(wordsFor('lately')).toBe(masteryWords);
  });
});

describe('wordFor', () => {
  it('is the topic’s mastery word, or its speed word', () => {
    expect(wordFor({ band: 'developing' }, 'lately', 180).label).toBe('Developing');
    expect(wordFor({ band: 'started' }, 'all', 180).label).toBe('Just started');
    expect(wordFor({ avgSecs: 180 }, 'speed', 180).label).toBe('Optimal speed');
    expect(wordFor({ avgSecs: 210 }, 'speed', 180).label).toBe('Borderline');
    expect(wordFor({ avgSecs: 211 }, 'speed', 180).label).toBe('Critical risk');
    expect(wordFor({ avgSecs: null }, 'speed', 180).label).toBe('No timing yet');
  });
});
