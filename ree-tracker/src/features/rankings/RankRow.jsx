// One line of a ranking, as a namecard: place (and its change since last week), framed
// picture, name, title and a small line, over their banner, then a panel with their badges and
// the main figure. The words sit where the banner has faded out, the figures on the panel. With `onOpen` the whole row is a
// button that opens the learner's details; without it (the pinned copy of your row, which screen readers skip) it is plain.
// Who's online is said in words, first on the small line: a green dot had to be
// explained, and colour alone said it.
import { memo } from 'react';
import { TITLES } from '@ree/shared/rewards';
import { cn } from '../../components/ui';
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from '../people/FramedAvatar';
import BannerFade from './BannerFade';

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

/** The title they picked; none for one who never did (everyone starts with the same). */
export const titleOf = (id) => TITLES.find((t) => t.id === id)?.label;

export const RankRow = memo(function RankRow({ uid, rank, name, avatar, frame, banner, title, badges = [], main, unit, detail, change, presence, me = false, pinned = false, rowRef, onOpen }) {
  const open = onOpen && !pinned;
  const Line = open ? 'button' : 'div';
  const worn = titleOf(title);
  return (
    <li
      ref={rowRef}
      aria-hidden={pinned || undefined}
      data-me={me || undefined}
      data-pinned={pinned || undefined}
      className={cn(
        'group relative isolate rounded-[var(--radius-lg)] border bg-surface overflow-hidden',
        me ? 'border-[var(--accent)] shadow-[0_0_0_1px_var(--accent)]' : 'border-border',
        pinned && 'sticky bottom-[calc(var(--bottom-bar-h,0px)+0.5rem)] z-10 shadow-lg',
      )}
    >
      <Line
        {...(open ? { type: 'button', onClick: () => onOpen(uid), 'aria-haspopup': 'dialog' } : {})}
        className={cn('w-full min-h-17 @2xl:min-h-19 flex items-stretch text-left rounded-[inherit]', open && 'cursor-pointer')}
      >
        <span className="relative isolate flex-1 min-w-0 flex items-center gap-2 @2xl:gap-3 pl-2 @2xl:pl-4">
          {/* Under the panel's round edge, so the picture runs behind it. */}
          <BannerFade banner={banner} uid={uid} className="-right-10 w-[50%] @lg:w-[60%]" />
          <span className="shrink-0 w-7 @2xl:w-9 flex flex-col items-center tabular-nums">
            <span className="text-base @2xl:text-xl font-bold leading-tight text-textMain">{rank ?? '–'}</span>
            <ChangeMark change={change} />
          </span>
          <FramedAvatar name={name} avatar={avatar} frame={frame} className="size-14 @2xl:size-17 -mx-1" initial="!text-sm" />
          <span className="flex-1 min-w-0 flex flex-col gap-0.5 py-2 pr-9 @lg:pr-3 [text-shadow:0_0_3px_var(--bg-surface),0_0_8px_var(--bg-surface),0_0_14px_var(--bg-surface)]">
            <span className="flex items-center gap-2 min-w-0 text-sm @2xl:text-base font-semibold text-textMain">
              <span className="truncate" title={name}>{name}</span>
              {me && <span className="shrink-0 px-1.5 rounded-full text-micro font-semibold text-[var(--on-accent)] bg-[color-mix(in_srgb,var(--accent)_88%,black)] [text-shadow:none]">You</span>}
            </span>
            {(worn || detail || PRESENCE[presence]) && (
              <span className="flex flex-wrap items-center gap-x-2 leading-4 text-micro text-textMain tabular-nums">
                {worn && <span className="@max-lg:hidden font-semibold text-[var(--accent-text)]">{worn}</span>}
                <Presence presence={presence} />{detail && PRESENCE[presence] && <span aria-hidden="true">·</span>}{detail}
              </span>
            )}
          </span>
        </span>
        <span className="relative z-10 shrink-0 min-w-19 flex items-center justify-end gap-3 pl-5 pr-3 @2xl:pl-6 @2xl:pr-4 bg-surface border-l border-border rounded-l-full">
          {/* A phone's row has no room for them; the card a tap opens has them. */}
          {badges.length > 0 && (
            <span className="flex gap-1 @max-2xl:hidden">{badges.map((b) => <BadgeArt key={b.id} badge={b} className="size-11" />)}</span>
          )}
          {main != null && (
            <span className="min-w-11 flex flex-col items-center tabular-nums text-textMain">
              <span className="text-xl font-bold leading-tight">{main}</span>
              {unit && <span className="text-micro text-muted2"> {unit}</span>}
            </span>
          )}
        </span>
      </Line>
    </li>
  );
});
