// The top three as taller namecards on steps: 1st in the middle and tallest, 2nd left, 3rd right.
// The list itself runs 1, 2, 3, so a screen reader and the Tab key follow the
// places. Each card is one button that opens that learner's details.
// Gold, silver and bronze are mixed into the card's own colour, so the score on
// each step keeps the text colour's contrast in every theme.
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from '../people/FramedAvatar';
import { Star } from '../../components/ui/icons';
import { bannerFile } from './BannerFade';
import { ChangeMark, Presence, titleOf } from './RankRow';

const STEP = {
  1: { hue: 'var(--rank-gold)', col: 'col-start-2', banner: 'h-20 @2xl:h-36', avatar: 'size-24 -mt-12 @2xl:size-32 @2xl:-mt-16', initial: '!text-2xl', foot: 'py-5 @2xl:py-7', main: 'text-3xl @2xl:text-4xl' },
  2: { hue: 'var(--rank-silver)', col: 'col-start-1', banner: 'h-16 @2xl:h-28', avatar: 'size-20 -mt-10 @2xl:size-28 @2xl:-mt-14', initial: '!text-lg', foot: 'py-3.5 @2xl:py-5', main: 'text-2xl @2xl:text-3xl' },
  3: { hue: 'var(--rank-bronze)', col: 'col-start-3', banner: 'h-16 @2xl:h-28', avatar: 'size-20 -mt-10 @2xl:size-28 @2xl:-mt-14', initial: '!text-lg', foot: 'py-2 @2xl:py-3', main: 'text-2xl @2xl:text-3xl' },
};
const mix = (hue, pct) => `color-mix(in srgb, ${hue} ${pct}%, var(--bg-surface))`;

/** `rows`: up to three, each { uid, rank, name, avatar, frame, banner, title, badges, main, unit, change, presence }. */
export default function Podium({ rows, uid, onOpen }) {
  return (
    <ol aria-label="Top three" className="grid grid-cols-[1fr_1.15fr_1fr] items-end gap-2 @2xl:gap-4 w-full pt-2">
      {rows.map((r) => {
        const step = STEP[r.rank];
        const me = r.uid === uid;
        const worn = titleOf(r.title);
        return (
          <li key={r.uid} data-podium={r.rank} data-me={me || undefined} className={`row-start-1 min-w-0 flex flex-col items-center gap-1.5 ${step.col}`}>
            {r.rank === 1 && <Star size={22} strokeWidth={1.75} aria-hidden="true" fill="currentColor" style={{ color: step.hue }} />}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => onOpen(r.uid)}
              className="group w-full flex flex-col items-center overflow-hidden rounded-t-[var(--radius-lg)] border-2 border-b-0 cursor-pointer btn-press"
              style={{ borderColor: step.hue, background: mix(step.hue, 7) }}
            >
              <span aria-hidden="true" className={`w-full overflow-hidden bg-surface2 ${step.banner}`}>
                <img src={bannerFile(r)} alt="" width="640" height="200" draggable="false" className="size-full object-cover object-[62%_50%] transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none" />
              </span>
              <span className="relative">
                <FramedAvatar name={r.name} avatar={r.avatar} frame={r.frame} className={step.avatar} initial={step.initial} ringed />
                <span
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 min-w-6 h-6 px-1 rounded-full border-2 flex items-center justify-center text-xs font-bold tabular-nums text-textMain"
                  style={{ borderColor: step.hue, background: mix(step.hue, 25) }}
                >
                  <span className="sr-only">Place </span>{r.rank}
                </span>
              </span>
              <span className="w-full min-w-0 flex flex-col items-center gap-0.5 px-1.5 pt-1.5 pb-3">
                <span className="w-full text-sm @2xl:text-base font-semibold leading-tight line-clamp-2 break-words text-center text-textMain group-hover:underline underline-offset-2" title={r.name}>{r.name}</span>
                {worn && <span className="text-micro font-semibold text-center text-[var(--accent-text)]">{worn}</span>}
                <span className="min-h-4 inline-flex flex-wrap items-center justify-center gap-x-1.5 text-micro text-muted2">
                  {me && <span className="font-semibold text-[var(--accent-text)]">You</span>}
                  <Presence presence={r.presence} />
                  <ChangeMark change={r.change} />
                </span>
                {r.badges?.length > 0 && (
                  <span className="flex gap-1.5 pt-1.5 @max-2xl:hidden">{r.badges.map((b) => <BadgeArt key={b.id} badge={b} className="size-11" />)}</span>
                )}
              </span>
              <span
                className={`w-full flex flex-col items-center justify-center border-t tabular-nums text-textMain ${step.foot}`}
                style={{ borderColor: mix(step.hue, 50), background: `linear-gradient(${mix(step.hue, 42)}, ${mix(step.hue, 14)})` }}
              >
                <span className={`font-bold leading-none ${step.main}`}>{r.main}</span>
                <span className="text-micro mt-1">{r.unit}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
