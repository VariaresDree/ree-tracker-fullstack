// src/features/rankings/RankRow.jsx
//
// One line of a ranking: rank, name, a main figure, a detail line that wraps
// (a thin subject's "few answers" must not push the rest off a phone), an
// optional second line (Overall's streak) and an optional Details disclosure
// (its own 44 px button, never the whole row). A list item, not a button. Colours: the rank number of 1-3 is the podium hue mixed
// toward the text colour (45%, as the old list did at 55%: gold needed more ink to reach 4.5:1 on the light card), and the arrows use the
// status tokens, which the theme-contrast test holds to 4.5:1 as text. The
// online dot is decoration; the words ("online", "active today") are the signal.
import { memo, useId, useState } from 'react';
import { ChevronDown, ChevronUp } from '../../components/ui/icons';

const RANK_HUE = ['var(--rank-gold)', 'var(--rank-silver)', 'var(--rank-bronze)'];
const medalStyle = (rank) => {
  const hue = RANK_HUE[rank - 1];
  if (!hue) return undefined;
  return {
    background: `color-mix(in srgb, ${hue} 18%, transparent)`,
    borderColor: hue,
    color: `color-mix(in srgb, ${hue} 45%, var(--text-main))`,
  };
};

/** "▲2" or "▼1" with a spoken label, or nothing when there is no change. */
export function ChangeMark({ change, className = '' }) {
  if (!Number.isFinite(change) || change === 0) return null;
  const up = change > 0;
  const n = Math.abs(change);
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums ${up ? 'text-success' : 'text-danger'} ${className}`}>
      <span aria-hidden="true">{up ? '▲' : '▼'}{n}</span>
      <span className="sr-only">{up ? 'up' : 'down'} {n} since last week</span>
    </span>
  );
}

function PresenceDot({ presence }) {
  if (presence !== 'online' && presence !== 'today') return null;
  const online = presence === 'online';
  return (
    <span className="inline-flex items-center shrink-0">
      <span
        aria-hidden="true"
        className="inline-block w-2 h-2 rounded-full border-2"
        style={{
          borderColor: 'var(--accent-success)',
          background: online ? 'var(--accent-success)' : 'transparent',
        }}
      />
      <span className="sr-only">{online ? 'online' : 'active today'}</span>
    </span>
  );
}

export const RankRow = memo(function RankRow({ rank, name, main, detail, extra, details, change, presence, me = false, pinned = false, rowRef }) {
  const medal = rank >= 1 && rank <= 3;
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  // The pinned copy is hidden from screen readers, so it holds no control.
  const disclosure = details && !pinned;
  return (
    <li
      ref={rowRef}
      aria-hidden={pinned || undefined}
      data-me={me || undefined}
      data-pinned={pinned || undefined}
      className={`flex flex-col p-3 min-h-11 rounded-[var(--radius-default)] border ${
        me ? 'bg-[color-mix(in_srgb,var(--accent)_10%,var(--bg-surface))] border-[color-mix(in_srgb,var(--accent)_35%,transparent)]' : 'border-transparent'
      } ${pinned ? 'sticky bottom-[calc(var(--bottom-bar-h,0px)+0.5rem)] z-10 shadow-lg bg-surface border-border2' : ''}`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`shrink-0 w-8 h-8 rounded-full border flex items-center justify-center text-xs font-bold tabular-nums ${medal ? '' : 'bg-surface2 border-border2 text-muted'}`}
          style={medal ? medalStyle(rank) : undefined}
          data-medal={medal ? rank : undefined}
        >
          {rank ?? '—'}
        </span>
        <span className="flex-1 min-w-0 flex flex-col">
          <span className={`flex items-center gap-2 min-w-0 text-sm font-bold ${me ? 'text-[var(--accent-text)]' : 'text-textMain'}`}>
            <span className="truncate" title={name}>{name}</span>
            {me && <span className="text-micro uppercase shrink-0">You</span>}
            <PresenceDot presence={presence} />
          </span>
          {detail && <span data-detail className="text-micro text-muted2 tabular-nums break-words">{detail}</span>}
          {extra}
        </span>
        <ChangeMark change={change} className="shrink-0" />
        <span className="shrink-0 text-sm font-bold tabular-nums text-textMain">{main}</span>
        {disclosure && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={`Details for ${name}`}
            onClick={() => setOpen((o) => !o)}
            className="shrink-0 -my-2 -mr-2 inline-flex items-center justify-center gap-0.5 min-h-11 min-w-11 px-1 rounded-[var(--radius-default)] text-micro text-muted2 hover:bg-surface2"
          >
            {/* On a phone the chevron alone (the label names it), so the subject line keeps its width. */}
            <span className="hidden sm:inline">Details</span>
            {open ? <ChevronUp size={14} strokeWidth={2} aria-hidden="true" /> : <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />}
          </button>
        )}
      </div>
      {disclosure && (
        <p id={detailsId} hidden={!open} className="pl-11 pt-1 text-micro text-muted2 tabular-nums">{details}</p>
      )}
    </li>
  );
});
