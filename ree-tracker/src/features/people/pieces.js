// What a piece needs, in words. Pure. (The list: @ree/shared/rewards.)
import { LEVELS } from '@ree/shared/rewards';
import { leftLine } from '../achievements/nextUp';

const holderOf = (needs, badges) => badges.find((b) => b.id === needs.badge);
/** Free, or its badge is held at the level it asks for. */
export const isHeld = (piece, badges) => !piece?.needs || (holderOf(piece.needs, badges)?.level ?? 0) >= piece.needs.level;
/** "Silver in Mathematics", or the badge's name when it has no levels. */
export function needText(needs, badges) {
  const b = holderOf(needs, badges);
  return b.single ? b.name : `${LEVELS[needs.level - 1]} in ${b.name}`;
}
/** "7 more right answers", to the level asked for. */
export function leftText(needs, badges) {
  const b = holderOf(needs, badges);
  return leftLine({ ...b, level: needs.level - 1 });
}
export const nameOf = (piece) => (piece.level ? `${piece.label}, ${LEVELS[piece.level - 1]}` : piece.label);
/** '2027-04' as "April 2027". */
export const monthOf = (ym) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
