import { describe, it, expect } from 'vitest';
import { carryOn, leftAt, markCheck, missedIn, NO_PLACES } from './lessonPlaces';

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
});
