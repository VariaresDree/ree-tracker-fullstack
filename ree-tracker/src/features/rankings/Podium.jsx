// The top three on steps: 1st in the middle and tallest, 2nd left, 3rd right.
// The list itself runs 1, 2, 3, so a screen reader and the Tab key follow the
// places. Each column is one button that opens that learner's details.
// Gold, silver and bronze are mixed into the card's own colour, so the score on
// each step keeps the text colour's contrast in every theme.
import { BANNERS } from '@ree/shared/rewards';
import FramedAvatar from '../people/FramedAvatar';
import { Star } from '../../components/ui/icons';
import { ChangeMark, Presence } from './RankRow';

const STEP = {
  1: { hue: 'var(--rank-gold)', col: 'col-start-2', height: 'h-28', avatar: 'size-24', initial: '!text-2xl' },
  2: { hue: 'var(--rank-silver)', col: 'col-start-1', height: 'h-20', avatar: 'size-20', initial: '!text-lg' },
  3: { hue: 'var(--rank-bronze)', col: 'col-start-3', height: 'h-16', avatar: 'size-20', initial: '!text-lg' },
};
const mix = (hue, pct) => `color-mix(in srgb, ${hue} ${pct}%, var(--bg-surface))`;

/** `rows`: up to three, each { uid, rank, name, avatar, frame, banner, main, unit, change, presence }. */
export default function Podium({ rows, uid, onOpen }) {
  return (
    <ol aria-label="Top three" className="grid grid-cols-3 items-end gap-2 sm:gap-3 w-full max-w-xl mx-auto pt-2">
      {rows.map((r) => {
        const step = STEP[r.rank];
        const me = r.uid === uid;
        return (
          <li key={r.uid} data-podium={r.rank} data-me={me || undefined} className={`row-start-1 min-w-0 ${step.col}`}>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(r.uid)}
              className="group w-full flex flex-col items-center gap-1.5 rounded-[var(--radius-lg)] cursor-pointer btn-press"
            >
              {r.rank === 1 && <Star size={20} strokeWidth={1.75} aria-hidden="true" fill="currentColor" style={{ color: step.hue }} />}
              <span className="relative w-full flex justify-center pt-6 mb-1.5">
                <span aria-hidden="true" className="absolute inset-x-0 top-0 h-16 overflow-hidden rounded-[var(--radius-default)] border-2 bg-surface2" style={{ borderColor: step.hue }}>
                  <img src={`/rewards/banners/${r.banner ?? BANNERS[0].id}.svg`} alt="" width="640" height="200" draggable="false" className="size-full object-cover" />
                </span>
                <FramedAvatar name={r.name} avatar={r.avatar} frame={r.frame} className={step.avatar} initial={step.initial} ringed />
                <span
                  className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 min-w-6 h-6 px-1 rounded-full border-2 flex items-center justify-center text-xs font-bold tabular-nums text-textMain"
                  style={{ borderColor: step.hue, background: mix(step.hue, 25) }}
                >
                  <span className="sr-only">Place </span>{r.rank}
                </span>
              </span>
              <span className="w-full min-w-0 flex flex-col items-center">
                <span className={`w-full text-sm font-semibold leading-tight line-clamp-2 break-words text-center group-hover:underline underline-offset-2 ${me ? 'text-[var(--accent-text)]' : 'text-textMain'}`} title={r.name}>{r.name}</span>
                <span className="min-h-4 inline-flex flex-wrap items-center justify-center gap-x-1.5 text-micro text-muted2">
                  {me && <span className="text-micro font-semibold text-[var(--accent-text)]">You</span>}
                  <Presence presence={r.presence} />
                  <ChangeMark change={r.change} />
                </span>
              </span>
              <span
                className={`w-full ${step.height} flex flex-col items-center justify-center rounded-t-[var(--radius-lg)] border border-b-0 tabular-nums text-textMain`}
                style={{ borderColor: step.hue, background: `linear-gradient(${mix(step.hue, 42)}, ${mix(step.hue, 8)})` }}
              >
                <span className={`font-bold leading-none ${r.rank === 1 ? 'text-3xl' : 'text-2xl'}`}>{r.main}</span>
                <span className="text-micro mt-1">{r.unit}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
