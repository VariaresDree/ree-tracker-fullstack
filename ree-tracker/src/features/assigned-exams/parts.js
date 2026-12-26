// A long paper taken a part at a time: an assigned exam of more than PART_FROM
// items offers even blocks of about PART_SIZE, each with its share of the time.
// Only the whole exam sets a place or counts for the reviewer; a part's answers
// count toward what you've practised of the set. Pure.
const PART_FROM = 60;
const PART_SIZE = 50;
/** Untimed practice on what's left of a set takes this many at a time. */
export const LEFT_AT_ONCE = 100;

/** [{ from, to, timeLimitSecs }] (item numbers, from 1), or [] for a set short enough to sit whole. */
export function examParts({ itemCount = 0, timeLimitSecs = 0 } = {}) {
  if (itemCount <= PART_FROM) return [];
  const n = Math.max(2, Math.round(itemCount / PART_SIZE));
  const edge = (i) => Math.round((itemCount * i) / n);
  return Array.from({ length: n }, (_, i) => {
    const from = edge(i) + 1;
    const to = edge(i + 1);
    const minutes = Math.round((timeLimitSecs * (to - from + 1)) / itemCount / 60);
    return { from, to, timeLimitSecs: Math.max(1, minutes) * 60 };
  });
}

export const partLabel = (p) => `Items ${p.from}–${p.to}`;
