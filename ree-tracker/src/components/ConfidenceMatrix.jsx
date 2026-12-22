// src/components/ConfidenceMatrix.jsx
//
// How often you were right when you were sure, and when you weren't: a bar
// each, split into right and wrong, with shares as well as counts. It was four
// bare numbers in a square ("13"), which didn't say out of how many.
import React from 'react';
import { Panel } from './ui';
import { Crosshair } from './ui/icons';
import { drillPreset } from '../features/active-recall/presets';
import { PractiseLink } from '../features/analytics/sections/shared';

// The unsure row holds low AND medium: "weren't sure", not "low confidence".
const ROWS = [
  { title: 'When you were sure', parts: [{ key: 'hc', label: 'Right', fill: 'var(--accent-success)' }, { key: 'hw', label: 'Blind spots', fill: 'var(--accent-danger)' }] },
  { title: 'When you weren’t sure', parts: [{ key: 'lc', label: 'Right anyway', fill: 'var(--color-reeCyan)' }, { key: 'lw', label: 'Wrong', fill: 'var(--text-muted)' }] },
];

function Row({ title, parts, counts }) {
  const n = parts.map((p) => Number(counts[p.key]) || 0);
  const total = n[0] + n[1];
  const exact = total > 0 ? Math.round((n[0] / total) * 100) : 0;
  // Two parts of one whole: they add to 100, and neither is rounded away.
  const first = n[0] > 0 && n[1] > 0 ? Math.min(99, Math.max(1, exact)) : exact;
  const pct = [first, 100 - first];
  return (
    <div role="group" aria-label={title} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-textMain">{title}</h3>
        <span className="text-xs text-muted2 tabular-nums">{total > 0 ? `${total} ${total === 1 ? 'answer' : 'answers'}` : 'No answers yet'}</span>
      </div>
      {total > 0 && (
        <>
          <div aria-hidden="true" className="flex gap-0.5 h-3">
            {parts.map((p, i) => n[i] > 0 && (
              <span key={p.key} className="min-w-1 rounded-[2px] first:rounded-l-full last:rounded-r-full" style={{ flexGrow: n[i], flexBasis: 0, background: p.fill }} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {parts.map((p, i) => (
              <p key={p.key} className={`flex flex-col ${i === 1 ? 'text-right items-end' : ''}`}>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted2">
                  <span aria-hidden="true" className="size-2 rounded-full" style={{ background: p.fill }} />{p.label}
                </span>
                <span className="tabular-nums">
                  <span className="text-xl font-semibold text-textMain">{pct[i]}%</span>{' '}
                  <span className="text-xs text-muted2">{n[i]}</span>
                </span>
              </p>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ConfidenceMatrix({ stats }) {
  const counts = stats?.matrix || {};
  return (
    <Panel icon={Crosshair} eyebrow="Confidence" title="Were you right when you were sure?" className="h-full" bodyClassName="flex flex-col gap-6">
      {ROWS.map((r) => <Row key={r.title} {...r} counts={counts} />)}
      {counts.hw > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted2">
            <strong className="font-semibold text-textMain">Blind spots</strong>, sure and wrong, cost the most: you don’t know to study them.
          </p>
          <PractiseLink preset={drillPreset({ mode: 'blind-spot' })}>Drill your blind spots</PractiseLink>
        </div>
      )}
    </Panel>
  );
}

export default React.memo(ConfidenceMatrix);
