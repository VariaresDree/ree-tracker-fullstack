// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { __resetHandoutsSeen, lastSeen, marksSince, newSince, seeHandouts } from '../materials/handoutsSeen';
import { lastHandout, rememberHandout } from '../materials/recentHandouts';
import { factsOf } from './sections';
import { searchLibrary } from './search';

const NOTHING = { summary: null, fresh: 0, files: null, quizzes: null };
const summary = (over = {}) => ({ handouts: { total: 240, newest: [] }, lessons: { read: 12, total: 214 }, cardsDue: 8, notes: 3, bookmarks: 1, ...over });

beforeEach(() => { localStorage.clear(); __resetHandoutsSeen(); });

describe('factsOf', () => {
  it('gives each section its number', () => {
    expect(factsOf({ summary: summary(), fresh: 3, files: 4, quizzes: 2 })).toEqual({
      handouts: '240 files, 3 new', lessons: '12 of 214 subtopics read', formulas: '8 due for review', conversion: 'Convert, calculate, look up',
      files: '4 on this device', quizzes: '2 on this device', notebook: '3 notes, and your mistakes', bookmarks: '1 question saved',
    });
  });
  it('says what a section is for when there’s nothing to count, or it isn’t known', () => {
    const bare = factsOf({ summary: summary({ lessons: { read: 0, total: 214 }, cardsDue: 0, notes: 0, bookmarks: 0 }), fresh: 0, files: 0, quizzes: 0 });
    expect(bare).toMatchObject({ handouts: '240 files', lessons: '214 subtopics to read', formulas: 'Formulas and constants', files: 'Keep your own here', bookmarks: 'Questions you save' });
    expect(Object.values(factsOf(NOTHING)).join(' ')).not.toMatch(/\d|undefined|null/);
  });
});

describe('what’s new in Handouts', () => {
  const items = [{ id: 'old', createdAt: '2026-12-01T00:00:00Z' }, { id: 'new', createdAt: '2026-12-20T00:00:00Z' }, { id: 'newer', createdAt: '2026-12-21T00:00:00Z' }];
  it('is nothing on a first visit, and what came since on the next', () => {
    expect(newSince(items, lastSeen('ana'))).toEqual([]);
    seeHandouts('ana', '2026-12-10T00:00:00.000Z');
    expect(newSince(items, lastSeen('ana')).map((m) => m.id)).toEqual(['newer', 'new']);
    expect(lastSeen('ben')).toBeNull();
  });
  it('clears the count on opening, but keeps the marks until the app is opened again', () => {
    localStorage.setItem('ree.handouts.seen.ana', '2026-12-10T00:00:00.000Z');
    seeHandouts('ana', '2026-12-24T00:00:00.000Z');
    expect(newSince(items, lastSeen('ana'))).toEqual([]);
    expect(newSince(items, marksSince('ana'))).toHaveLength(2);
    seeHandouts('ana', '2026-12-24T01:00:00.000Z'); // back to the tab
    expect(newSince(items, marksSince('ana'))).toHaveLength(2);
    __resetHandoutsSeen();
    expect(newSince(items, marksSince('ana'))).toEqual([]);
  });
  it('remembers the last handout by name, but not a website', () => {
    rememberHandout('ana', 'm1', 'AC notes');
    rememberHandout('ana', 'm2');
    expect(lastHandout('ana')).toEqual({ id: 'm1', name: 'AC notes' });
    expect(lastHandout('ben')).toBeNull();
  });
});

describe('searchLibrary', () => {
  const holds = {
    folders: [{ id: 'f1', name: 'Power factor week' }], materials: [{ id: 'm1', name: 'Power factor correction', type: 'pdf', folderId: 'f1' }, { id: 'm2', name: 'Power site', type: 'link', url: 'https://x.test', folderId: null }],
    tos: { EE: ['Electric Circuits 1', 'Power System Analysis'] }, subtopics: [{ id: 's1', name: 'Power factor', subject: 'EE', topic: 'Electric Circuits 1' }],
    cards: [{ id: 'c1', name: 'Power factor', topic: { name: 'Electric Circuits 1' } }], notes: [{ targetType: 'card', targetId: 'c1', body: 'pf is\nP over S, the power factor', target: { name: 'Power factor' } }], files: [{ id: 'x1', name: 'My power factor sheet.pdf' }],
  };
  const byId = (q) => Object.fromEntries(searchLibrary(q, holds).map((g) => [g.id, g]));
  it('looks in every section, for every word, and opens the thing itself', () => {
    const found = byId('power factor');
    expect(Object.keys(found)).toEqual(['handouts', 'lessons', 'formulas', 'conversion', 'notebook', 'files']);
    expect(found.handouts.hits.map((h) => h.to)).toEqual(['/library?tab=handouts&folder=f1', '/library?tab=handouts&folder=f1&material=m1']);
    expect(found.lessons.hits[0].to).toBe('/library?tab=lessons&subject=EE&topic=Electric+Circuits+1&at=s1');
    expect(found.formulas.hits[0]).toMatchObject({ to: '/library?tab=formulas', state: { search: 'Power factor' } });
    expect(found.conversion.hits[0].to).toMatch(/^\/library\?tab=conversion&view=tools&tool=/);
    expect(found.notebook.hits[0].title).toBe('pf is P over S, the power factor');
    expect(found.files.hits[0].to).toBe('/library?tab=files&file=x1');
  });
  it('a website opens in the browser', () => {
    expect(byId('site').handouts.hits).toEqual([expect.objectContaining({ href: 'https://x.test' })]);
  });
  it('lists a few of each, the closest name first, and says how many more', () => {
    const cards = ['Total power', 'Power', 'Real power', 'Power loss', 'Peak power', 'Mean power', 'Power gain'].map((name, i) => ({ id: `${i}`, name }));
    const [g] = searchLibrary('power', { cards }).filter((x) => x.id === 'formulas');
    expect(g.hits.map((h) => h.title)).toEqual(['Power', 'Power loss', 'Power gain', 'Total power', 'Real power']);
    expect(g.more).toBe(2);
  });
  it('finds nothing for nothing', () => {
    expect(searchLibrary('  ', holds)).toEqual([]);
    expect(searchLibrary('zzzz', holds)).toEqual([]);
  });
});
