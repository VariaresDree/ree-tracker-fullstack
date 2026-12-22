// The forecast in a sentence. The average alone doesn't pass the board, so a
// subject under the floor comes first, and "On track" needs the chance of
// passing behind it: an average of 78% with Math at 51% passes about half the
// time.
import { GENERAL_AVERAGE, SUBJECT_FLOOR, toDisplaySubject } from '@ree/shared';

const LIKELY = 0.75;

export function forecastHeadline({ projection, pass = 0, early = false }) {
  const mean = projection?.projectedGWA?.mean;
  if (!Number.isFinite(mean)) return 'Projected board outcome';
  if (early) return 'Too early to call';
  const subjects = Object.entries(projection.subjects || {});
  const named = (list) => list.map(([s]) => toDisplaySubject(s)).join(' and ');
  const points = Math.round(Math.abs(mean - GENERAL_AVERAGE));
  const said = `${points} ${points === 1 ? 'point' : 'points'}`;
  const short = mean < GENERAL_AVERAGE && points > 0;

  const under = subjects.filter(([, s]) => s?.expected < SUBJECT_FLOOR);
  if (under.length > 0) {
    return `${named(under)} ${under.length === 1 ? 'is' : 'are'} under the ${SUBJECT_FLOOR}% floor${short ? `, and the average is ${said} short` : ''}`;
  }
  if (short) return `${said} short of the pass mark`;
  if (points === 0) return 'Right at the pass mark';
  if (pass >= LIKELY) return `On track: ${said} above the pass mark`;
  const close = subjects.filter(([, s]) => s?.low < SUBJECT_FLOOR);
  return `${said} above the pass mark, but ${close.length > 0 ? `${named(close)} could fall under the ${SUBJECT_FLOOR}% floor` : 'not safe yet'}`;
}
