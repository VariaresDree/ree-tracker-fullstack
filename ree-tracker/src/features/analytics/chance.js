// A forecast's chance as a whole percent. Never a flat 0 or 100: it's an estimate, and
// "0%" read as a verdict to a learner ten points short of the pass mark.
export function chance(p) {
  const n = Math.round((Number(p) || 0) * 100);
  return n < 1 ? '<1' : n > 99 ? '>99' : String(n);
}
