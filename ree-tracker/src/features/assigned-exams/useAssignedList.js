// The list state both assigned-exam pages share: subject tab, view (By topic /
// By section), the topic or section picked, the search, and folding. The page
// passes its own filter (Show: to take / taken; or draft / published) and
// draws the cards from `blocks` (organize.byTopic / bySection).
import { useMemo, useState } from 'react';
import { byTopic, bySection, FOLD_ABOVE, matchesSearch, placeIndex, subjectOf, subjectTabs } from './organize';
import { useListPlace, useModuleFolds } from './listPlace';
import { codeChoices, codeOf, OWN } from './source';

/** A card's value in the address: a topic id ("whole" for the whole subject) or a section id. */
export const focusOf = (block) => (block.kind === 'section' ? block.section.id : block.topic?.id ?? 'whole');

/**
 * `data`: { items, sections, syllabus } from the server (null while loading).
 * `filter`: which of the found sets to show. `firstSubject(tabs, items)`: the
 * tab to open on when the address names none.
 */
export function useAssignedList(data, { filter, firstSubject } = {}) {
  const place = useListPlace();
  const [search, setSearch] = useState('');
  const all = data?.items;
  // The review-center codes, counted over every set; picking one narrows everything below.
  const codes = useMemo(() => codeChoices(all), [all]);
  const code = codes.some((c) => c.key === place.code) ? place.code : 'all';
  const items = useMemo(() => (code === 'all' ? all : (all || []).filter((e) => (codeOf(e.title) || OWN) === code)), [all, code]);
  const context = useMemo(() => placeIndex(data || {}), [data]);
  const tabs = useMemo(() => subjectTabs(items), [items]);
  const subject = tabs.some((t) => t.value === place.subject) ? place.subject : (firstSubject?.(tabs, items || []) ?? tabs[0]?.value);
  const inSubject = useMemo(() => (items || []).filter((e) => subjectOf(e) === subject), [items, subject]);
  const arrange = place.view === 'section' ? bySection : byTopic;
  // The picker's cards: every one in the subject, whatever the filter says.
  const pickable = useMemo(() => arrange(inSubject, context), [arrange, inSubject, context]);
  const picked = pickable.find((b) => focusOf(b) === place.focus);
  const focus = picked ? place.focus : 'all';
  // A search looks in every subject, so a set is found wherever it sits.
  const searching = search.trim() !== '';
  const base = useMemo(() => (searching
    ? (items || []).filter((e) => matchesSearch(e, search, context))
    : picked ? picked.exams : inSubject), [searching, items, search, context, picked, inSubject]);
  const shown = filter ? base.filter(filter) : base;
  const blocks = arrange(shown, context);
  const foldable = !searching && focus === 'all' && blocks.length > FOLD_ABOVE;
  const folds = useModuleFolds(blocks.map((b) => b.key), foldable);
  return {
    items: all || [],
    context,
    codes,
    code,
    setCode: (value) => { place.setCode(value); setSearch(''); },
    tabs,
    subject,
    setSubject: (value) => { place.setSubject(value); setSearch(''); },
    view: place.view,
    setView: place.setView,
    pickable,
    focus,
    setFocus: place.setFocus,
    clearPicks: place.clearPicks,
    search,
    setSearch,
    searching,
    inSubject,
    base,
    shown,
    blocks,
    foldable,
    folds,
  };
}
