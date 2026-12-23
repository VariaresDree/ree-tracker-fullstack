import { FormField, Input, SegmentedControl, Select } from '../../components/ui';
import { OWN } from './source';

// The top of an assigned-exam list, shared by Exams › Assigned and Admin ›
// Assigned exams: subject tabs, By topic / By section, the review-center
// code (CG2024A, PSept2026L, …, Own sets; shown once there are two), Search (every
// subject) and the picker for one topic or section. `pickLabel(block)` words
// each picker entry (the learner's progress, the admin's set count);
// `children` are the page's own filters, beside the search. On a phone the
// labels are only for a screen reader, so the first card shows without scrolling.
const VIEWS = [{ value: 'topic', label: 'By topic' }, { value: 'section', label: 'By section' }];

export default function ListToolbar({ list, pickLabel, compact = false, searchLabel = 'Find a set', children }) {
  const { tabs, subject, setSubject, view, setView, pickable, focus, setFocus, search, setSearch, searching, codes = [], code = 'all', setCode } = list;
  const total = codes.reduce((n, c) => n + c.count, 0);
  const noun = view === 'section' ? 'Section' : 'Topic';
  // Beside the topic picker on a phone, so it adds no row of its own.
  const codePicker = codes.length > 1 && setCode ? (
    <FormField label="Review center" quietLabel>
      <Select value={code} onChange={(e) => setCode(e.target.value)}>
        <option value="all">All centers · {total}</option>
        {codes.map((c) => <option key={c.key} value={c.key}>{c.key === OWN ? 'Own sets' : c.key} · {c.count}</option>)}
      </Select>
    </FormField>
  ) : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {tabs.length > 1 && (
          <SegmentedControl
            label="Subject"
            value={subject}
            onChange={setSubject}
            options={tabs.map((t) => ({ value: t.value, label: `${t.label} · ${t.count}` }))}
            className="sm:max-w-md"
          />
        )}
        <SegmentedControl label="Arrange by" size="sm" value={view} onChange={setView} options={VIEWS} className="sm:max-w-xs" />
      </div>
      {compact ? codePicker && <div className="sm:max-w-xs">{codePicker}</div> : (
        <div
          role="search"
          aria-label={searchLabel}
          className={codePicker
            ? 'grid grid-cols-2 gap-3 items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_minmax(0,18rem)_auto]'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)_auto]'}
        >
          <FormField label="Search" quietLabel className={codePicker ? 'col-span-2 lg:col-span-1' : undefined}>
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title, topic or section" />
          </FormField>
          {codePicker}
          <FormField label={noun} quietLabel hint={searching ? `A search looks in every ${noun.toLowerCase()}.` : undefined}>
            <Select value={focus} onChange={(e) => setFocus(e.target.value)} disabled={searching}>
              <option value="all">All {view === 'section' ? 'sections' : 'topics'} · {pickable.length}</option>
              {pickable.map((b) => <option key={b.key} value={b.kind === 'section' ? b.section.id : b.topic?.id ?? 'whole'}>{pickLabel(b)}</option>)}
            </Select>
          </FormField>
          {children && <div className={codePicker ? 'col-span-2 lg:col-span-1' : undefined}>{children}</div>}
        </div>
      )}
    </div>
  );
}
