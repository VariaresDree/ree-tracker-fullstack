import { describe, it, expect } from 'vitest';
import { glanceOf, jobStatus, verdictOf } from './systemState';

const NOW = Date.parse('2026-12-24T04:00:00Z');
const ran = (job, over = {}) => ({ job, last: { ok: true }, late: false, ...over });
const task = (label, state) => ({ label, state });
const GOOD = {
  ai: { tasks: { a: task('Practice questions', 'ok'), b: task('Explanations', 'unknown') } },
  jobs: [ran('reminders'), ran('subtopic-tags')],
  versions: [{ version: 'new', people: 4 }], errors: [], current: 'new', now: NOW,
};
const line = (id, over) => glanceOf({ ...GOOD, ...over }).find((l) => l.id === id);

describe('glanceOf', () => {
  it('is all good when it is', () => {
    const lines = glanceOf(GOOD);
    expect(lines.map((l) => l.state)).toEqual(['good', 'good', 'good', 'good']);
    expect(verdictOf(lines)).toBe('Everything is working');
  });

  it('names the AI features that can’t answer before the ones that are slow', () => {
    const tasks = { a: task('Practice questions', 'backup'), b: task('Explanations', 'down') };
    expect(line('ai', { ai: { tasks } })).toMatchObject({ state: 'bad', text: 'No model can answer for Explanations.' });
    tasks.b.state = 'ok';
    expect(line('ai', { ai: { tasks } }).state).toBe('look');
  });

  it('never calls what it couldn’t read good', () => {
    expect(line('ai', { ai: null }).state).toBe('unknown');
    expect(line('jobs', { jobs: undefined }).state).toBe('unknown');
  });

  it('a failed job is worse than a late one, and one never run is worth a look', () => {
    expect(line('jobs', { jobs: [ran('reminders', { last: { ok: false } }), ran('subtopic-tags', { late: true })] })).toMatchObject({ state: 'bad', text: 'Daily reminders failed last time.' });
    expect(line('jobs', { jobs: [ran('reminders'), ran('subtopic-tags', { last: null })] }).state).toBe('look');
    expect(jobStatus(ran('reminders')).text).toBe('On time');
  });

  it('counts only errors seen in the last 7 days against it', () => {
    const e = (day) => ({ lastSeenAt: `2026-12-${day}T04:00:00Z` });
    expect(line('errors', { errors: [e(23), e('01')] })).toMatchObject({ state: 'look', text: '1 kind in the last 7 days.' });
    expect(line('errors', { errors: [e('01')] })).toMatchObject({ state: 'good', text: 'None in the last 7 days. 1 older one to dismiss.' });
  });

  it('says who is on another version, which is not a fault', () => {
    expect(line('versions', { versions: [{ version: 'new', people: 3 }, { version: 'old', people: 1 }] })).toMatchObject({ state: 'good', text: '1 person last used another version. It updates when they open the app.' });
  });
});

describe('verdictOf', () => {
  it('leads with what is broken', () => {
    expect(verdictOf([{ state: 'bad' }, { state: 'look' }])).toBe('1 thing not working');
    expect(verdictOf([{ state: 'look' }, { state: 'look' }, { state: 'unknown' }])).toBe('Working, with 2 things to look at');
  });
});
