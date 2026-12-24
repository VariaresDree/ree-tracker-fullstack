// One line of a ranking: place, picture, name, a small line under it, the
// change since last week and the main figure. With `onOpen` the whole row is a
// button that opens the learner's details; without it (the pinned copy of your row, which screen readers skip) it is plain.
// Who's online is said in words, first on the small line: a green dot had to be
// explained, and colour alone said it.
import { memo } from 'react';
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from '../people/FramedAvatar';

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

const PRESENCE = { online: 'Online', today: 'Active today' };

/** "Online" or "Active today", in words; nothing when hidden or away. */
export function Presence({ presence }) {
  if (!PRESENCE[presence]) return null;
  return <span className={presence === 'online' ? 'font-semibold text-success' : undefined}>{PRESENCE[presence]}</span>;
}

export const RankRow = memo(function RankRow({ uid, rank, name, avatar, frame, badge, main, unit, detail, change, presence, me = false, pinned = false, rowRef, onOpen }) {
  const open = onOpen && !pinned;
  const Line = open ? 'button' : 'div';
  return (
    <li
      ref={rowRef}
      aria-hidden={pinned || undefined}
      data-me={me || undefined}
      data-pinned={pinned || undefined}
      className={`rounded-[var(--radius-default)] border ${
        me ? 'bg-[color-mix(in_srgb,var(--accent)_10%,var(--bg-surface))] border-[color-mix(in_srgb,var(--accent)_35%,transparent)]' : 'bg-surface border-border'
      } ${pinned ? 'sticky bottom-[calc(var(--bottom-bar-h,0px)+0.5rem)] z-10 shadow-lg' : ''}`}
    >
      <Line
        {...(open ? { type: 'button', onClick: () => onOpen(uid), 'aria-haspopup': 'dialog' } : {})}
        className={`w-full min-h-14 px-3 py-2 flex items-center gap-3 text-left rounded-[inherit] ${open ? 'cursor-pointer hover:bg-surface2' : ''}`}
      >
        <span className="shrink-0 w-6 text-center text-sm font-semibold tabular-nums text-muted2">{rank ?? '–'}</span>
        <FramedAvatar name={name} avatar={avatar} frame={frame} className="size-12 -my-1 -mx-1" initial="!text-xs" />
        <span className="flex-1 min-w-0 flex flex-col">
          <span className={`flex items-center gap-2 min-w-0 text-sm font-semibold ${me ? 'text-[var(--accent-text)]' : 'text-textMain'}`}>
            <span className="truncate" title={name}>{name}</span>
            {me && <span className="text-micro shrink-0">You</span>}
          </span>
          {(detail || PRESENCE[presence]) && (
            <span className="text-micro text-muted2 tabular-nums break-words">
              <Presence presence={presence} />{detail && PRESENCE[presence] && ' · '}{detail}
            </span>
          )}
        </span>
        {/* A phone's row has no room for it; the card a tap opens has it. */}
        {badge && <BadgeArt badge={badge} className="size-9 -my-1 max-sm:hidden" />}
        <ChangeMark change={change} className="shrink-0" />
        {main != null && (
          <span className="shrink-0 text-right tabular-nums text-textMain">
            <span className="text-base font-bold">{main}</span>
            {unit && <span className="text-micro text-muted2"> {unit}</span>}
          </span>
        )}
      </Line>
    </li>
  );
});
