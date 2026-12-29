// What a piece needs, in words. Pure. (The list: @ree/shared/rewards.)
import { ART, BANNERS, FRAMES, LEVELS, levelName, TITLES } from '@ree/shared/rewards';
import { leftLine } from '../achievements/nextUp';

const holderOf = (needs, badges) => badges.find((b) => b.id === needs.badge);
/** Free, or its badge is held at the level it asks for. */
export const isHeld = (piece, badges) => !piece?.needs || (holderOf(piece.needs, badges)?.level ?? 0) >= piece.needs.level;
/** "Silver in Mathematics", or the badge's name when it has no levels. */
export function needText(needs, badges) {
  const b = holderOf(needs, badges);
  if (!b) return 'a badge your reviewer gives';
  if (b.id === 'road') return `stop ${needs.level} on the road`;
  return b.single ? b.name : `${levelName(b.id, needs.level)} in ${b.name}`;
}
/** "7 more right answers", to the level asked for. */
export function leftText(needs, badges) {
  const b = holderOf(needs, badges);
  return b && leftLine({ ...b, level: needs.level - 1 });
}
/** Pieces not held, the closest first: for each badge the next one it brings, by how far along it is; then the rest, in the list's order. */
export function closestFirst(pieces, badges) {
  const share = ({ needs }) => {
    const b = holderOf(needs, badges);
    return b ? Math.min(1, b.count / b.levels[needs.level - 1]) : 0;
  };
  const next = new Map(); // badge → its piece at the lowest level
  for (const p of pieces) if (!next.has(p.needs.badge) || p.needs.level < next.get(p.needs.badge).needs.level) next.set(p.needs.badge, p);
  const near = [...next.values()].sort((a, b) => share(b) - share(a));
  return [...near, ...pieces.filter((p) => !near.includes(p))];
}
export const nameOf = (piece) => (piece.level ? `${piece.label}, ${LEVELS[piece.level - 1]}` : piece.label);
/** '2027-04' as "April 2027". */
export const monthOf = (ym) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

// What a level of a badge brings: its kind, the change to make to a profile, its name in a
// sentence and on its own. Pictures last: they are the one piece not worn in a tap (NewBadgeCard).
const BRINGS = [
  ['frame', FRAMES, (p) => ({ frame: p.id }), (p) => `the ${p.label} frame`, (p) => `Frame ${p.label}`],
  ['banner', BANNERS, (p) => ({ banner: p.id }), (p) => `the banner ${p.label}`, (p) => `Banner ${p.label}`],
  ['title', TITLES, (p) => ({ title: p.id }), (p) => `the title ${p.label}`, () => 'Title'],
  ['picture', ART, (p) => ({ avatar: `art:${p.id}` }), (p) => `the picture ${p.label}`, (p) => `Picture ${p.label}`],
];
/** Every piece one level of a badge brings: [{ kind, piece, change, text, says }]. */
export const broughtBy = (badge, level) => BRINGS.flatMap(([kind, list, change, text, says]) => list.filter((p) => p.needs?.badge === badge && p.needs.level === level).map((piece) => ({ kind, piece, change: change(piece), text: text(piece), says: says(piece) })));
/** What a badge's new levels unlock, the highest first and a frame before the rest: the first piece, or null. */
export function unlocks({ id, level, newLevels = 1 }) {
  for (let at = level; at > level - newLevels; at -= 1) {
    const [first] = broughtBy(id, at);
    if (first) return { change: first.change, text: first.text };
  }
  return null;
}

/** The hardest-won frame, banner and title they hold, for the places still empty in `wearing`. */
export function suggestedLook(badges, wearing) {
  const rank = ({ needs }) => (needs.badge === 'road' ? needs.level * 0.4 : needs.level); // ten stops to the others' four levels
  const best = (list) => list.filter((p) => p.needs && isHeld(p, badges)).sort((a, b) => rank(b) - rank(a))[0];
  return Object.fromEntries([['frame', FRAMES], ['banner', BANNERS], ['title', TITLES]]
    .filter(([kind]) => !wearing[kind]).map(([kind, list]) => [kind, best(list)?.id]).filter(([, id]) => id));
}
