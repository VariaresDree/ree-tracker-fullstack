// src/components/ConfidenceMatrix.jsx
import React from 'react';
import { Link } from 'react-router-dom';
import { Card, Panel } from './ui';
import { Crosshair, CircleAlert } from './ui/icons';

const CELLS = [
  // Plain words (2026-11-13): "Imposter" and "Deficient" judged the learner.
  { key: 'hc', label: 'Sure and right', sub: 'High confidence · correct', color: 'var(--accent-success)' },
  { key: 'hw', label: 'Blind spot', sub: 'High confidence · wrong', color: 'var(--accent-danger)' },
  // The bottom row holds low AND medium: "Not sure", not "Low confidence".
  { key: 'lc', label: 'Unsure but right', sub: 'Not sure · correct', color: 'var(--color-reeAmber-text)' },
  { key: 'lw', label: 'Unsure and wrong', sub: 'Not sure · wrong', color: 'var(--text-muted2)' },
];

function ConfidenceMatrix({ stats }) {
  const mc = stats?.matrix || { hc: 0, hw: 0, lc: 0, lw: 0 };

  return (
    <Panel icon={Crosshair} eyebrow="Calibration" title="Confidence vs accuracy" className="h-full" bodyClassName="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {CELLS.map((c) => (
          <Card
            key={c.key}
            variant="inset"
            className="p-4 sm:p-5"
            style={{ borderColor: `color-mix(in srgb, ${c.color} 22%, var(--border-main))` }}
          >
            {/* flex-wrap: at very narrow cell widths (2-col grid on a phone)
                even a wrapped label can't fit alongside the shrink-0 hero
                number on the same line — measured live, e.g. "Deficient"
                still clipped at 45/68px. Safe to add here (unlike KpiTile's
                row): neither child has flex-basis:0, so flex-wrap's overflow
                check sees each one's real natural size and wraps correctly. */}
            <div className="flex flex-wrap justify-between items-center gap-x-2">
              {/* `truncate` on the sub-label clipped it against the big
                  shrink-0 number sharing this row — measured live, e.g.
                  "High confidence · correct" rendered 98px of the 132px it
                  needed. This column is already min-w-0 inside a plain
                  (non-flex-basis-0) flex-col, so simply dropping truncate
                  lets it wrap within its already-allocated width instead of
                  clipping — nothing on this row has flex:1 1 0%, so this
                  doesn't hit the same wrap-fit footgun KpiTile's row did. */}
              <div className="flex flex-col min-w-0 pr-2">
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: c.color }}>
                  {c.label}
                </span>
                <span className="text-micro text-muted mt-0.5">{c.sub}</span>
              </div>
              <div className="text-4xl sm:text-5xl text-display tabular-nums shrink-0" style={{ color: c.color }}>
                {mc[c.key]}
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card variant="inset" className="p-4 flex items-start gap-2.5">
        <CircleAlert size={16} strokeWidth={2} className="shrink-0 mt-0.5" style={{ color: 'var(--accent-danger)' }} />
        <p className="text-xs text-muted2 leading-relaxed">
          <strong className="text-textMain font-semibold">Blind spots</strong> (high confidence, wrong) hurt your
          predicted score the most.{' '}
          <Link to="/progress?tab=weak-spots" onClick={() => window.scrollTo?.(0, 0)} className="font-medium text-[var(--accent-text)] underline underline-offset-2">Fix them in Weak spots</Link>
        </p>
      </Card>
    </Panel>
  );
}

export default React.memo(ConfidenceMatrix);
