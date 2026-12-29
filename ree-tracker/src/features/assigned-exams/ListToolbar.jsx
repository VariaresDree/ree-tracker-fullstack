import { FormField, Input, SegmentedControl, Select } from '../../components/ui';
import { cn } from '../../components/ui/cn';
import PhoneFilters from './PhoneFilters';
import { OWN } from './source';
import { focusOf } from './useAssignedList';

// The top of an assigned-exam list, shared by Exams › Assigned and Admin ›
// Assigned exams: subject tabs, By topic / By section, the review-center
// code (CG2024A, P2026L, …, Own sets; shown once there are two), Search (every
// subject) and the picker for one topic or section. `pickLabel(block)` words
// each picker entry (the learner's progress, the admin's set count). `show` is the page's own
// filter, { value, onChange, options: [{ value, label, name? }] }, 'all' for off, beside the
// search. `phone` (PHONE, for a list long enough to search): the subjects and one row, Search
// and Filter, with the rest in a sheet (PhoneFilters).
export const PHONE = '(max-width: 639px)';
const VIEWS = [{ value: 'topic', label: 'By topic' }, { value: 'section', label: 'By section' }];

export default function ListToolbar({ list, pickLabel, compact = false, searchLabel = 'Find a set', show, phone = false }) {
  const { tabs, subject, setSubject, view, setView, pickable, focus, setFocus, search, setSearch, searching, codes = [], code = 'all', setCode } = list;
  const total = codes.reduce((n, c) => n + c.count, 0);
  const noun = view === 'section' ? 'Section' : 'Topic';
  const codeLabel = (key) => (key === OWN ? 'Own sets' : key);
  const centers = codes.length > 1 && setCode ? (
    <Select value={code} onChange={(e) => setCode(e.target.value)}>
      <option value="all">All centers · {total}</option>
      {codes.map((c) => <option key={c.key} value={c.key}>{codeLabel(c.key)} · {c.count}</option>)}
    </Select>
  ) : null;
  const picker = (
    <Select value={focus} onChange={(e) => setFocus(e.target.value)} disabled={searching}>
      <option value="all">All {view === 'section' ? 'sections' : 'topics'} · {pickable.length}</option>
      {pickable.map((b) => <option key={b.key} value={focusOf(b)}>{pickLabel(b)}</option>)}
    </Select>
  );
  const subjects = tabs.length > 1 && (
    <SegmentedControl
      label="Subject"
      value={subject}
      onChange={setSubject}
      options={tabs.map((t) => ({ value: t.value, label: `${t.label} · ${t.count}` }))}
      className="max-sm:basis-full sm:max-w-md"
    />
  );
  if (phone) {
    return (
      <PhoneFilters
        list={list} searchLabel={searchLabel} show={show} noun={noun} codeLabel={codeLabel} subjects={subjects} centers={centers} picker={picker}
        arrange={<SegmentedControl label="Arrange by" value={view} onChange={setView} options={VIEWS} />}
      />
    );
  }
  const codePicker = centers && <FormField label="Review center" quietLabel>{centers}</FormField>;
  return (
    <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-stretch sm:gap-3">
      <div className="max-sm:contents sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
        {subjects}
        <SegmentedControl label="Arrange by" size="sm" value={view} onChange={setView} options={VIEWS} tight className="max-sm:shrink-0 sm:max-w-xs" />
      </div>
      {compact ? codePicker && <div className="max-sm:grow sm:max-w-xs">{codePicker}</div> : (
        <div
          role="search"
          aria-label={searchLabel}
          className={codePicker
            ? 'grid grid-cols-2 gap-3 items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_minmax(0,18rem)_auto]'
            : 'grid gap-3 grid-cols-[minmax(0,1fr)_minmax(0,18rem)] items-end lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)_auto]'}
        >
          <FormField label="Search" quietLabel className={cn(codePicker && 'col-span-2 lg:col-span-1')}>
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sets" />
          </FormField>
          {codePicker}
          <FormField label={noun} quietLabel hint={searching ? `A search looks in every ${noun.toLowerCase()}.` : undefined}>{picker}</FormField>
          {show && <SegmentedControl label="Show" size="sm" {...show} className={cn(codePicker && 'col-span-2 lg:col-span-1')} />}
        </div>
      )}
    </div>
  );
}
