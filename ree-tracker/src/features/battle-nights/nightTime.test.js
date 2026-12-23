import { describe, it, expect } from 'vitest';
import { fromFields, goingNames, nightWhen, nowText, phaseAt, toFields, untilText } from './nightTime';
import { nightText } from './shareNight';
import { battleLabel } from '../exams/battleModes';

const T = Date.parse('2026-12-27T21:00:00+08:00');
const MIN = 60_000;
const night = { id: 'NIGHT1', phase: 'upcoming', startsAt: new Date(T).toISOString(), startedAt: null, endsAt: null, timeLimitSecs: 1800, weekly: true, config: { mode: 'blended', count: 20 } };
const live = { ...night, phase: 'live', startedAt: night.startsAt, endsAt: new Date(T + 30 * MIN).toISOString() };

describe('when a battle night is', () => {
  it('is written in Manila time', () => {
    expect(nightWhen(night.startsAt)).toBe('Sunday, 27 December, 9:00 PM');
    expect(toFields(night.startsAt)).toEqual({ date: '2026-12-27', time: '21:00' });
    expect(fromFields({ date: '2026-12-27', time: '21:00' })).toBe(night.startsAt);
    expect(fromFields({ date: '', time: '21:00' })).toBe(null);
  });

  it('counts down by the calendar, then by the clock', () => {
    expect(untilText(T, Date.parse('2026-12-24T22:00:00+08:00'))).toBe('in 3 days');
    expect(untilText(T, Date.parse('2026-12-24T08:00:00+08:00'))).toBe('in 3 days');
    expect(untilText(T, Date.parse('2026-12-26T20:00:00+08:00'))).toBe('tomorrow');
    expect(untilText(T, T - 130 * MIN)).toBe('in 2 h 10 min');
    expect(untilText(T, T - 120 * MIN)).toBe('in 2 h');
    expect(untilText(T, T - 12 * MIN)).toBe('in 12 min');
  });

  it('moves from waiting to the lobby to the battle by the clock', () => {
    expect(phaseAt(night, T - 11 * MIN)).toBe('upcoming');
    expect(phaseAt(night, T - 10 * MIN)).toBe('open');
    expect(phaseAt(night, T + 10 * MIN + 1)).toBe('over');
    expect(phaseAt(live, T + 29 * MIN)).toBe('live');
    expect(phaseAt(live, T + 30 * MIN)).toBe('over');
    expect(nowText(night, T - 522_000)).toBe('The lobby is open. Starts in 8:42');
    expect(nowText(night, T + MIN)).toMatch(/Called off at 9:10 PM/);
    expect(nowText(live, T + 8 * MIN)).toBe('Started 8 min ago, 22 min left');
    expect(nowText(night, T - 60 * MIN)).toBe(null);
  });

  it('names a few of who is going', () => {
    const p = ['Ana', 'Ben', 'Carlo', 'Dan', 'Eva'].map((displayName) => ({ displayName }));
    expect(goingNames(p)).toBe('Ana, Ben, Carlo and 2 more');
    expect(goingNames(p.slice(0, 2))).toBe('Ana, Ben');
  });

  it('the message for the group chat has the date, what it is, and the night’s own link', () => {
    expect(nightText(night)).toBe('Battle night on REE.ai\nSunday, 27 December, 9:00 PM, then every week\nMixed · 20 questions · 30 min\nhttps://ree-tracker.vercel.app/battle-night/NIGHT1');
  });

  it('a mix is called one, not a full mock', () => {
    expect(battleLabel({ mode: 'blended', count: 20 })).toBe('Mixed');
    expect(battleLabel({ mode: 'blended', count: 100 })).toBe('Full mock');
    expect(battleLabel({ mode: 'blended' })).toBe('Full mock');
  });
});
