import { beforeEach, describe, expect, it, vi } from 'vitest';

const mostlyMath = { microTopics: { Algebra: { subject: 'Mathematics', attempts: 200 }, Machines: { subject: 'EE', attempts: 5 } } };
let balance;
beforeEach(async () => { vi.resetModules(); balance = await import('./subjectBalance'); });

describe('startSubject', () => {
  it('is the subject furthest behind its share of the board', () => {
    const start = balance.startSubject(mostlyMath);
    expect(start).toMatchObject({ subject: 'EE', weight: 45, share: 2 });
    expect(balance.balanceLine(start)).toBe('EE is 45% of the board but 2% of your answers.');
  });

  it('is nothing with too few answers to say, or none', () => {
    expect(balance.startSubject({ microTopics: { Algebra: { subject: 'Mathematics', attempts: 30 } } })).toBeNull();
    expect(balance.startSubject(null)).toBeNull();
  });

  it('a subject the learner picks wins until the app is reopened', () => {
    balance.pickSubject('Mathematics');
    expect(balance.startSubject(mostlyMath)).toEqual({ subject: 'Mathematics', picked: true });
  });
});
