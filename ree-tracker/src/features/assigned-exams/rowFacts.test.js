import { describe, it, expect } from 'vitest';
import { rowChips, rowPills } from './rowFacts';

const base = { id: 'x', itemCount: 50, timeLimitSecs: 5400, availability: 'open', mine: null };
const none = { resuming: false, next: false, fresh: false };

describe('rowPills', () => {
  it('shows the best try, green at the pass mark', () => {
    expect(rowPills({ ...base, mine: { best: 78, attempts: 2 } }, none)).toEqual([{ tone: 'success', label: 'Best 78% · 2 tries' }]);
  });
  it('shows the best try in amber below the pass mark', () => {
    expect(rowPills({ ...base, mine: { best: 55, attempts: 1 } }, none)).toEqual([{ tone: 'amber', label: 'Best 55% · 1 try' }]);
  });
  it('says In progress while resuming', () => {
    expect(rowPills(base, { ...none, resuming: true })).toEqual([{ tone: 'velocity', label: 'In progress' }]);
  });
  it('a shut set that is resuming shows its shut pill only', () => {
    expect(rowPills({ ...base, availability: 'closed' }, { ...none, resuming: true }).map((p) => p.label)).toEqual(['Closed']);
  });
  it('a score wins over resuming', () => {
    expect(rowPills({ ...base, mine: { best: 80, attempts: 1 } }, { ...none, resuming: true })).toHaveLength(1);
  });
  it('says Up next, or New', () => {
    expect(rowPills(base, { ...none, next: true })).toEqual([{ tone: 'velocity', label: 'Up next' }]);
    expect(rowPills(base, { ...none, fresh: true })).toEqual([{ tone: 'velocity', label: 'New' }]);
  });
  it('Up next wins over New', () => {
    expect(rowPills(base, { ...none, next: true, fresh: true })).toEqual([{ tone: 'velocity', label: 'Up next' }]);
  });
  it('has no pill for a plain open set', () => {
    expect(rowPills(base, none)).toEqual([]);
  });
  it('names a shut set', () => {
    expect(rowPills({ ...base, availability: 'locked' }, none)).toEqual([{ tone: 'amber', label: 'Locked' }]);
    expect(rowPills({ ...base, availability: 'upcoming' }, none)).toEqual([{ tone: 'velocity', label: 'Not open yet' }]);
    expect(rowPills({ ...base, availability: 'closed' }, none)).toEqual([{ tone: 'neutral', label: 'Closed' }]);
  });
  it('closed with a score shows both, the score first', () => {
    expect(rowPills({ ...base, availability: 'closed', mine: { best: 78, attempts: 2 } }, none).map((p) => p.label)).toEqual(['Best 78% · 2 tries', 'Closed']);
  });
  it('locked with next shows Locked only', () => {
    expect(rowPills({ ...base, availability: 'locked' }, { ...none, next: true, fresh: true }).map((p) => p.label)).toEqual(['Locked']);
  });
});

describe('rowChips', () => {
  it('lists place, items and time', () => {
    expect(rowChips(base, { place: 'Test or Evaluation', practice: false })).toEqual(['Test or Evaluation', '50 items', '1 h 30 min timed']);
  });
  it('leaves out a missing place', () => {
    expect(rowChips(base, { place: null, practice: false })).toEqual(['50 items', '1 h 30 min timed']);
  });
  it('says untimed for practice', () => {
    expect(rowChips(base, { place: 'Practice Problems', practice: true })).toEqual(['Practice Problems', '50 items', 'untimed']);
  });
});
