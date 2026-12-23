// src/features/analytics/sections/shared.jsx
//
// Building blocks for the Progress analytics sections: a titled card (h2 under
// the page's h1), and the loading and retry states every deep-analytics fetch
// needs.
import { Link } from 'react-router-dom';
import { Button, Panel, Skeleton } from '../../../components/ui';
import { ArrowRight } from '../../../components/ui/icons';

/**
 * The way on from an analysis: starts a Practice preset (2026-11-14: accuracy
 * by subject and calibration each showed a finding with
 * nothing to press). The same text link as the forecast's "Practise EE".
 */
export function PractiseLink({ preset, children }) {
  return (
    <Link
      to="/practice"
      state={{ preset }}
      className="self-start inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-[var(--accent-text)] hover:underline underline-offset-2"
    >
      {children} <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
    </Link>
  );
}

// The dashboard panel (Panel: an elevated Card, its header and body), kept
// under this name so the sections don't change.
export function SectionCard({ eyebrow, title, action, children, className }) {
  return (
    <Panel eyebrow={eyebrow} title={title} action={action} className={className}>
      {children}
    </Panel>
  );
}

/** Renders children once loaded; a skeleton while loading; a retry on error. */
export function DeepStatus({ status, retry, children }) {
  if (status === 'loading') {
    return (
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        <span className="sr-only">Loading…</span>
        <Skeleton className="h-5" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-5 w-3/5" />
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted2">Couldn’t load this right now. Check your connection, then try again.</p>
        <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>
      </div>
    );
  }
  return children;
}
