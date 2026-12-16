// Rankings pages come from one server snapshot, but a learner can still
// appear twice across pages (the list moved between requests, or the page
// repeated a row). Keep the rows already shown, in order, and add only the
// learners not yet in the list.
export const mergeByUid = (prev, next) => {
  const seen = new Set(prev.map((a) => a.uid));
  const added = [];
  for (const a of next) {
    if (seen.has(a.uid)) continue;
    seen.add(a.uid);
    added.push(a);
  }
  return [...prev, ...added];
};
