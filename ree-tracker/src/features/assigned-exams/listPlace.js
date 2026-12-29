// Where a reader is in a long list of assigned sets, shared by Exams › Assigned
// and Admin › Assigned exams.
//
// useListPlace: the subject tab, the view (by topic, or ?view=section), the
// review-center code (?code=P2026L) and the one topic or section picked, kept in the address (?subject=EE&topic=<id>,
// or ?view=section&section=<id>), so coming back from a set's review,
// Proofread or Results lands on the same card. Changes replace the history
// entry, as tabs do.
//
// useModuleFolds: which cards are open when a list is long enough to fold
// them (organize FOLD_ABOVE). Folded cards show one line; Open all opens
// every one.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useListPlace() {
  const [params, setParams] = useSearchParams();
  // The address last asked for, which can be ahead of the one drawn: setParams' own `prev` is the
  // drawn one, so on a slow phone a second pick within half a second undid the first.
  const latest = useRef(params);
  useEffect(() => { latest.current = params; }, [params]);
  const put = useCallback((changes) => {
    const p = new URLSearchParams(latest.current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) p.set(key, value);
      else p.delete(key);
    }
    latest.current = p;
    setParams(p, { replace: true });
  }, [setParams]);
  const view = params.get('view') === 'section' ? 'section' : 'topic';
  return {
    subject: params.get('subject'),
    view,
    // The topic (a topic id, or "whole") or the section (its id) picked.
    focus: params.get(view),
    // Another subject has other topics: its picker starts on All.
    setSubject: useCallback((subject) => put({ subject, topic: null, section: null }), [put]),
    setView: useCallback((next) => put({ view: next === 'section' ? 'section' : null, topic: null, section: null }), [put]),
    setFocus: useCallback((value) => put({ [view]: value === 'all' ? null : value }), [put, view]),
    // The review-center code picked ("P2026L", or "own"; null: every set).
    code: params.get('code'),
    // Back to every center keeps the topic or section picked: it is still there.
    setCode: useCallback((value) => put(value === 'all' ? { code: null } : { code: value, topic: null, section: null }), [put]),
    clearPicks: useCallback(() => put({ code: null, topic: null, section: null }), [put]),
  };
}

export function useModuleFolds(keys, foldable) {
  const [open, setOpen] = useState(() => new Set());
  const allOpen = keys.length > 0 && keys.every((k) => open.has(k));
  const toggle = useCallback((key) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  }), []);
  const setAll = useCallback((value) => setOpen(value ? new Set(keys) : new Set()), [keys]);
  const isOpen = useCallback((key) => !foldable || open.has(key), [foldable, open]);
  return useMemo(() => ({ isOpen, toggle, allOpen, setAll }), [isOpen, toggle, allOpen, setAll]);
}
