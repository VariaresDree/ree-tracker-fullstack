import { describe, it, expect } from 'vitest';
import { applyLine, BOARD_DATES, boardLabel, boardMeantBy, upcomingBoards } from './boardDates';

const [april, september] = BOARD_DATES;

describe('REE board dates', () => {
  it('every sitting is two days in a row, with the Master Electrician exam the day after', () => {
    const day = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
    for (const b of BOARD_DATES) {
      expect([day(b.date, b.last), day(b.last, b.rme)]).toEqual([1, 1]);
      expect(b.applyFrom < b.applyBy && b.applyBy < b.date).toBe(true);
    }
  });

  it('names a sitting and offers only the ones ahead', () => {
    expect(boardLabel(april)).toBe('Apr 26–27, 2027');
    expect(upcomingBoards('2026-12-24')).toEqual([april, september]);
    expect(upcomingBoards('2027-04-26')).toEqual([september]);
    expect(upcomingBoards('2027-12-01')).toEqual([]);
  });

  it('says when to apply, until it closes', () => {
    expect(applyLine(april, '2026-12-24')).toBe('PRC takes applications Jan 26 to Mar 29.');
    expect(applyLine(april, '2027-03-29')).toBe('PRC takes applications until Mar 29.');
    expect(applyLine(april, '2027-03-30')).toBeNull();
    expect(applyLine(undefined, '2026-12-24')).toBeNull();
  });

  it.each([
    ['2027-04-01', april], ['2027-04-24', april], ['2027-08-20', september],
    ['2027-04-26', null], ['2027-04-27', null], ['2027-04-28', null], // the board's days, and the Master Electrician's
    ['2027-06-15', null], ['2026-11-20', null], [null, null],
  ])('a saved %s meant %o', (date, board) => {
    expect(boardMeantBy(date, '2026-12-24')).toBe(board);
  });
});
