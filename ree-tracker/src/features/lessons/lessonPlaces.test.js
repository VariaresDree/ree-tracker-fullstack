import { describe, it, expect } from 'vitest';
import { carryOn, leftAt, markCheck, missedIn, NO_PLACES, tidy } from './lessonPlaces';

const EC1 = { subject: 'EE', topic: 'Electric Circuits 1' };
const nodal = { id: 's3', name: 'Nodal Analysis' };

describe('lessonPlaces', () => {
  it('remembers the last page of each topic', () => {
    let p = leftAt(NO_PLACES, EC1, nodal);
    p = leftAt(p, { subject: 'EE', topic: 'Machines' }, { id: 'm1', name: 'Slip' });
    expect(p.topics['EE|Electric Circuits 1'].at).toBe('s3');
    expect(p.last).toEqual({ subject: 'EE', topic: 'Machines', id: 'm1', name: 'Slip' });
  });

  it('a topic read to its end is nothing to carry on with', () => {
    let p = leftAt(NO_PLACES, EC1, nodal);
    expect(carryOn(p)).toMatchObject({ topic: 'Electric Circuits 1', name: 'Nodal Analysis', missed: 0 });
    p = leftAt(p, EC1, null);
    expect(carryOn(p)).toBeNull();
    expect(p.topics['EE|Electric Circuits 1'].at).toBeUndefined();
  });

  it('keeps a missed check until it is got, and still offers the topic for it', () => {
    let p = markCheck(leftAt(NO_PLACES, EC1, null), EC1, 'Nodal Analysis', 1, true);
    p = markCheck(p, EC1, 'Nodal Analysis', 1, true); // once, however often
    p = markCheck(p, EC1, 'Mesh Analysis', 0, true);
    expect(missedIn(p, EC1)).toEqual([{ section: 'Nodal Analysis', index: 1 }, { section: 'Mesh Analysis', index: 0 }]);
    expect(carryOn(p)).toMatchObject({ subject: 'EE', topic: 'Electric Circuits 1', id: 'end', missed: 2 });
    p = markCheck(p, EC1, 'Nodal Analysis', 1, false);
    p = markCheck(p, EC1, 'Mesh Analysis', 0, false);
    expect(missedIn(p, EC1)).toEqual([]);
    expect(carryOn(p)).toBeNull();
  });

  // Today offered a subtopic switched off since, and counted questions a
  // lesson no longer has, with no way to clear either.
  it('forgets a page and checks the lesson no longer has', () => {
    let p = markCheck(leftAt(NO_PLACES, EC1, nodal), EC1, 'Nodal Analysis', 1, true);
    p = markCheck(p, EC1, 'Gone', 0, true);
    const has = (section) => section === 'Nodal Analysis';
    expect(tidy(p, EC1, ['s3'], has)).toMatchObject({ last: { id: 's3' } });
    expect(missedIn(tidy(p, EC1, ['s3'], has), EC1)).toEqual([{ section: 'Nodal Analysis', index: 1 }]);
    expect(tidy(p, EC1, ['other'], has).last).toBeNull();
    const clean = tidy(p, EC1, ['s3'], has);
    expect(tidy(clean, EC1, ['s3'], has)).toBe(clean); // nothing to do, nothing to save
  });

  it('a topic name with a bar in it survives', () => {
    const odd = { subject: 'EE', topic: 'A | B' };
    expect(carryOn(markCheck(NO_PLACES, odd, 'S', 0, true))).toMatchObject({ subject: 'EE', topic: 'A | B' });
  });
});
