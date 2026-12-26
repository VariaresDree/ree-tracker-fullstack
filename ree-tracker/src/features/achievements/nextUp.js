// Words and order for badges (server: services/badges.js, which holds the list). Pure.
export const plural = (n, one) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

export const day = (iso) => new Date(iso).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' });

/** The number the next level needs; null when there is none left. */
export const nextOf = (b) => b.levels[b.level] ?? null;
/** How far to it, 0 to 1. A level once reached stays, so a count may since have dropped below it. */
export const shareOf = (b) => (nextOf(b) === null ? 1 : Math.min(1, b.count / nextOf(b)));

/** What is left: "7 more right answers"; a run is reached in one go, so it says the run. */
export function leftLine(b) {
  const next = nextOf(b);
  if (next === null) return 'Every level reached';
  if (b.single) return b.about;
  if (b.best) return `Study ${plural(next, b.one)} in a row. Your best is ${b.count}`;
  return `${plural(Math.max(1, next - b.count), b.one).replace(/^([\d,]+) /, '$1 more ')}`;
}

// Within reach of someone who has done nothing yet, in one sitting or less.
const FIRST = ['first-spark', 'date-set', 'first-lesson'];

/** The three closest to their next level, each already begun; then the easiest firsts, then the list's order. The road has its own place. */
export function nextUp(badges, most = 3) {
  const open = badges.filter((b) => nextOf(b) !== null && b.id !== 'road');
  const begun = open.filter((b) => !b.single && b.count > 0).sort((a, b) => shareOf(b) - shareOf(a));
  const firsts = FIRST.map((id) => open.find((b) => b.id === id)).filter(Boolean);
  return [...new Set([...begun, ...firsts, ...open])].slice(0, most);
}

export const GROUPS = [{ id: 'skill', label: 'Skill' }, { id: 'habit', label: 'Habit' }, { id: 'exams', label: 'Exams' }, { id: 'together', label: 'Together' }, { id: 'given', label: 'From your reviewer' }];
/** One group's badges, the highest held first, the rest in the list's order. */
export const inGroup = (badges, group) => badges.map((b, i) => [b, i]).filter(([b]) => b.group === group).sort(([a, i], [b, j]) => (b.level > 0) - (a.level > 0) || i - j).map(([b]) => b);
