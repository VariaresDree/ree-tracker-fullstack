// The top of an assigned-exam list on a phone (ListToolbar's `phone`): the subjects, then
// Search with one Filter button beside it. Four more controls stood here, and the first set began
// three-quarters of the way down (2026-12-29). What is picked in the sheet stays in view as a chip,
// and a tap on the chip takes it off. `subjects`, `arrange`, `centers` and `picker` are
// ListToolbar's own controls (`centers` is null with one center).
import { useState } from 'react';
import { Button, FormField, Input, Modal, SegmentedControl } from '../../components/ui';
import { Settings2, X } from '../../components/ui/icons';
import { focusOf } from './useAssignedList';

export default function PhoneFilters({ list, searchLabel, show, noun, codeLabel, subjects, arrange, centers, picker }) {
  const [open, setOpen] = useState(false);
  const { pickable, focus, setFocus, search, setSearch, searching, code, setCode, shown } = list;
  const block = pickable.find((b) => focusOf(b) === focus); // none on All
  const shows = show.options.find((o) => o.value === show.value);
  const chips = [
    show.value !== 'all' && { key: 'show', label: shows.name ?? shows.label, off: () => show.onChange('all') },
    code !== 'all' && { key: 'code', label: codeLabel(code), off: () => setCode('all') },
    // A search looks in every topic, so the one picked is not at work.
    block && !searching && { key: 'focus', label: block.name, off: () => setFocus('all') },
  ].filter(Boolean);
  const clear = () => { show.onChange('all'); list.clearPicks(); };
  return (
    <div className="flex flex-col gap-2">
      {subjects}
      <div role="search" aria-label={searchLabel} className="flex items-center gap-2">
        <FormField label="Search" quietLabel className="flex-1 min-w-0">
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sets" />
        </FormField>
        <Button variant="secondary" onClick={() => setOpen(true)} aria-haspopup="dialog" className="shrink-0 min-h-11">
          <Settings2 size={16} strokeWidth={1.75} aria-hidden="true" /> Filter{chips.length > 0 && ` · ${chips.length}`}
        </Button>
      </div>
      {chips.length > 0 && (
        <ul aria-label="Filters on" className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <li key={c.key} className="max-w-full">
              <Button size="sm" variant="secondary" onClick={c.off} aria-label={`Remove filter: ${c.label}`} className="max-w-full">
                <span className="truncate">{c.label}</span> <X size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Modal
          open onClose={() => setOpen(false)} title="Filter sets"
          footer={(
            <>
              <Button variant="ghost" onClick={clear} disabled={chips.length === 0}>Clear all</Button>
              <Button onClick={() => setOpen(false)}>Show {shown.length} {shown.length === 1 ? 'set' : 'sets'}</Button>
            </>
          )}
        >
          {/* Top to bottom, each one narrows the next: a new center or arrangement starts on every topic. */}
          <div className="flex flex-col gap-4">
            <SegmentedControl label="Show" value={show.value} onChange={show.onChange} options={show.options} tight />
            {arrange}
            {centers && <FormField label="Review center">{centers}</FormField>}
            <FormField label={noun} hint={searching ? `A search looks in every ${noun.toLowerCase()}.` : undefined}>{picker}</FormField>
          </div>
        </Modal>
      )}
    </div>
  );
}
