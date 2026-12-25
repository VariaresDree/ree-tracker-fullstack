import { FormField, Input, SegmentedControl, Select } from '../../components/ui';
import { cn } from '../../components/ui/cn';
import { OWN } from './source';

// The top of an assigned-exam list, shared by Exams › Assigned and Admin ›
// Assigned exams: subject tabs, By topic / By section, the review-center
// code (CG2024A, PSept2026L, …, Own sets; shown once there are two), Search (every
// subject) and the picker for one topic or section. `pickLabel(block)` words
// each picker entry (the learner's progress, the admin's set count);
// `children` are the page's own filters, beside the search. On a phone the
// labels are only for a screen reader, and the parts share rows (the wrappers
// step aside, max-sm:contents): the subjects; the view and the search; the
// pickers. One each, they pushed the first card most of a screen down.
const VIEWS = [{ value: 'topic', label: 'By topic' }, { value: 'section', label: 'By section' }];
// Two pickers share a phone's row; one alone fills it.
const HALF = 'max-sm:grow max-sm:basis-[calc(50%-0.25rem)] max-sm:min-w-0';
const FULL = 'max-sm:basis-full';

export default function ListToolbar({ list, pickLabel, compact = false, searchLabel = 'Find a set', children }) {
  const { tabs, subject, setSubject, view, setView, pickable, focus, setFocus, search, setSearch, searching, codes = [], code = 'all', setCode } = list;
  const total = codes.reduce((n, c) => n + c.count, 0);
  const noun = view === 'section' ? 'Section' : 'Topic';
  // Beside the topic picker on a phone, so it adds no row of its own.
  const codePicker = codes.length > 1 && setCode ? (
    <FormField label="Review center" quietLabel className={compact ? undefined : HALF}>
      <Select value={code} onChange={(e) => setCode(e.target.value)}>
        <option value="all">All centers · {total}</option>
        {codes.map((c) => <option key={c.key} value={c.key}>{c.key === OWN ? 'Own sets' : c.key} · {c.count}</option>)}
      </Select>
    </FormField>
  ) : null;
  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-stretch sm:gap-3">
      <div className="max-sm:contents sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        {tabs.length > 1 && (
          <SegmentedControl
            label="Subject"
            value={subject}
            onChange={setSubject}
            options={tabs.map((t) => ({ value: t.value, label: `${t.label} · ${t.count}` }))}
            className="max-sm:basis-full sm:max-w-md"
          />
        )}
        <SegmentedControl label="Arrange by" size="sm" value={view} onChange={setView} options={VIEWS} tight className="max-sm:shrink-0 sm:max-w-xs" />
      </div>
      {compact ? codePicker && <div className="max-sm:grow sm:max-w-xs">{codePicker}</div> : (
        <div
          role="search"
          aria-label={searchLabel}
          className={codePicker
            ? 'max-sm:contents sm:grid sm:grid-cols-2 gap-3 items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_minmax(0,18rem)_auto]'
            : 'max-sm:contents sm:grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)_auto]'}
        >
          <FormField label="Search" quietLabel className={cn('max-sm:flex-1 max-sm:min-w-36', codePicker && 'sm:col-span-2 lg:col-span-1')}>
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sets" />
          </FormField>
          {codePicker}
          <FormField label={noun} quietLabel className={codePicker ? HALF : FULL} hint={searching ? `A search looks in every ${noun.toLowerCase()}.` : undefined}>
            <Select value={focus} onChange={(e) => setFocus(e.target.value)} disabled={searching}>
              <option value="all">All {view === 'section' ? 'sections' : 'topics'} · {pickable.length}</option>
              {pickable.map((b) => <option key={b.key} value={b.kind === 'section' ? b.section.id : b.topic?.id ?? 'whole'}>{pickLabel(b)}</option>)}
            </Select>
          </FormField>
          {children && <div className={cn(FULL, codePicker && 'sm:col-span-2 lg:col-span-1')}>{children}</div>}
        </div>
      )}
    </div>
  );
}
