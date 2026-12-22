// The forecast in a sentence: how far the pass mark is. A subject under the
// floor comes first, because the average alone doesn't pass the board.
import { GENERAL_AVERAGE, SUBJECT_FLOOR, toDisplaySubject } from '@ree/shared';

export function forecastHeadline({ projection, early = false }) {
  const mean = projection?.projectedGWA?.mean;
  if (!Number.isFinite(mean)) return 'Projected board outcome';
  if (early) return 'Too early to call';
  const points = Math.round(Math.abs(mean - GENERAL_AVERAGE));
  const said = `${points} ${points === 1 ? 'point' : 'points'}`;
  const under = Object.entries(projection.subjects || {}).filter(([, s]) => s?.expected < SUBJECT_FLOOR).map(([s]) => toDisplaySubject(s));
  if (mean >= GENERAL_AVERAGE && under.length > 0) return `${under.join(' and ')} ${under.length === 1 ? 'is' : 'are'} under the ${SUBJECT_FLOOR}% floor`;
  if (points === 0) return 'Right at the pass mark';
  return mean < GENERAL_AVERAGE ? `${said} short of the pass mark` : `On track: ${said} above the pass mark`;
}
