// src/features/conversion/ConversionTab.jsx
//
// Library > Units and tools. What's open lives in the URL, so a conversion can be
// linked and Back goes back a step. One search sits above every view and reaches
// all of them (everything.js).
import { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { SectionHeader, SegmentedControl, Skeleton } from '../../components/ui';
import { Calculator as CalculatorIcon, Ruler, Shapes, Superscript, Wrench } from '../../components/ui/icons';
import { lazy } from '../../utils/lazyWithRetry';
import SearchField from './SearchField';
import SearchResults from './SearchResults';
import UnitsPanel from './UnitsPanel';

const BoardTools = lazy(() => import('./BoardTools'));
const Calculator = lazy(() => import('./Calculator'));
const PrefixesPanel = lazy(() => import('./PrefixesPanel'));
const ShapesPanel = lazy(() => import('./shapes/ShapesPanel'));

const VIEWS = [
  { value: 'units', label: 'Units', icon: Ruler },
  { value: 'tools', label: 'Tools', icon: Wrench },
  { value: 'shapes', label: 'Shapes', icon: Shapes },
  { value: 'prefixes', label: 'Prefixes', icon: Superscript },
  { value: 'calculator', label: 'Calculator', icon: CalculatorIcon },
];

// Every address key a view uses, cleared before something found is opened.
const CLEAR = { view: null, cat: null, from: null, to: null, v: null, tool: null, shape: null, sum: null };

export default function ConversionTab() {
  const [params, setParams] = useSearchParams();
  const { key: page } = useLocation();
  const [typed, setTyped] = useState({ text: '', page });
  // Back while searching leaves the search too, rather than changing what's behind it.
  const query = typed.page === page ? typed.text : '';
  const setQuery = (text) => setTyped({ text, page });
  const [work, setWork] = useState({});
  const found = useRef(null);
  const [opened, setOpened] = useState(0); // counts openings, so the same shape found twice is gone to twice
  const searching = query.trim() !== '';
  // The button that opened it is gone, so the keyboard goes to what it opened. A shape then takes it from here.
  useEffect(() => { if (opened > 0) found.current?.focus(); }, [opened]);
  const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'units';
  const update = (patch, { push = false } = {}) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === undefined) next.delete(key);
      else next.set(key, value);
    }
    return next;
  }, { replace: !push });

  return (
    <div className="flex flex-col gap-5 min-w-0">
      <SectionHeader title="Units and tools" description="Convert a unit, work a formula, or look one up." />
      <SearchField label="Search units and tools" placeholder="psi, power factor, cone, gas constant…" value={query} onChange={setQuery} />
      {searching && <SearchResults query={query} onOpen={(to) => { update({ ...CLEAR, ...to }, { push: true }); setQuery(''); setOpened((n) => n + 1); }} />}
      {/* Kept while searching: a half-filled tool is still there when the search is cleared. */}
      <div ref={found} tabIndex={-1} hidden={searching} className={searching ? undefined : 'flex flex-col gap-5 min-w-0 outline-hidden'}>
      <SegmentedControl label="Show" value={view} onChange={(next) => update({ view: next === 'units' ? null : next, shape: null, sum: null }, { push: true })} options={VIEWS} stackIcons />
      {view === 'units' && (
        <UnitsPanel
          state={{ cat: params.get('cat'), from: params.get('from'), to: params.get('to'), v: params.get('v') }}
          onChange={update}
        />
      )}
      <Suspense fallback={<Skeleton className="h-64" />}>
        {view === 'tools' && <BoardTools work={work} onWork={setWork} tool={params.get('tool')} onTool={(tool) => update({ tool }, { push: true })} onCalculator={(sum) => update({ ...CLEAR, view: 'calculator', sum }, { push: true })} />}
        {view === 'shapes' && <ShapesPanel key={opened} shape={params.get('shape')} />}
        {view === 'prefixes' && <PrefixesPanel />}
        {view === 'calculator' && <Calculator start={params.get('sum') || ''} />}
      </Suspense>
      </div>
    </div>
  );
}
