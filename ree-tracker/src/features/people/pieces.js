// What a piece needs, in words. Pure. (The list: @ree/shared/rewards.)
import { ART, BANNERS, FRAMES, LEVELS, TITLES } from '@ree/shared/rewards';
import { leftLine } from '../achievements/nextUp';

const holderOf = (needs, badges) => badges.find((b) => b.id === needs.badge);
/** Free, or its badge is held at the level it asks for. */
export const isHeld = (piece, badges) => !piece?.needs || (holderOf(piece.needs, badges)?.level ?? 0) >= piece.needs.level;
/** "Silver in Mathematics", or the badge's name when it has no levels. */
export function needText(needs, badges) {
  const b = holderOf(needs, badges);
  if (!b) return 'a badge your reviewer gives';
  return b.single ? b.name : `${LEVELS[needs.level - 1]} in ${b.name}`;
}
/** "7 more right answers", to the level asked for. */
export function leftText(needs, badges) {
  const b = holderOf(needs, badges);
  return b && leftLine({ ...b, level: needs.level - 1 });
}
export const nameOf = (piece) => (piece.level ? `${piece.label}, ${LEVELS[piece.level - 1]}` : piece.label);
/** '2027-04' as "April 2027". */
export const monthOf = (ym) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

// What a level of a badge brings: the change to make to a profile, and its name in a sentence.
// Pictures last: they are the one piece not worn in a tap (NewBadgeCard).
const BRINGS = [
  [FRAMES, (p) => ({ frame: p.id }), (p) => `the ${p.label} frame`],
  [BANNERS, (p) => ({ banner: p.id }), (p) => `the banner ${p.label}`],
  [TITLES, (p) => ({ title: p.id }), (p) => `the title ${p.label}`],
  [ART, (p) => ({ avatar: `art:${p.id}` }), (p) => `the picture ${p.label}`],
];
/** What a badge's new levels unlock, the highest first and a frame before the rest: { change, text }, or null. */
export function unlocks({ id, level, newLevels = 1 }) {
  for (let at = level; at > level - newLevels; at -= 1) {
    for (const [list, change, text] of BRINGS) {
      const piece = list.find((p) => p.needs?.badge === id && p.needs.level === at);
      if (piece) return { change: change(piece), text: text(piece) };
    }
  }
  return null;
}
