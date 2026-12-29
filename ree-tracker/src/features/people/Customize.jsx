// Your profile › what to wear: frame, banner, picture, title and badges on display. Everything
// can be tried on; what isn't earned yet says what earns it. Native radios and checkboxes
// under the pictures, as in PicturePicker, so keys and a screen reader work as in any list.
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ART, BANNERS, FRAMES, LEVELS, levelName, SHOWN_MAX, TITLES } from '@ree/shared/rewards';
import Avatar from '../../components/Avatar';
import { Button, SegmentedControl, cn } from '../../components/ui';
import { Award, Images, Lock, ShieldCheck, Tag, User } from '../../components/ui/icons';
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from './FramedAvatar';
import { BannerThumb } from './PieceThumb';
import TitlePlate from './TitlePlate';
import { closestFirst, isHeld, leftText, nameOf, needText } from './pieces';

const KINDS = [
  { value: 'frame', label: 'Frame', icon: ShieldCheck }, { value: 'banner', label: 'Banner', icon: Images }, { value: 'picture', label: 'Picture', icon: User },
  { value: 'title', label: 'Title', icon: Tag }, { value: 'badges', label: 'Badges', icon: Award },
];
const CHOICE = 'relative flex flex-col items-center gap-1 p-2 h-full text-center rounded-[var(--radius-default)] border cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)]';
const PICKED = 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] border-[color-mix(in_srgb,var(--accent)_45%,transparent)]';
const PLAIN = 'border-transparent hover:bg-surface2';
const INPUT = 'absolute inset-0 size-full opacity-0 cursor-pointer';

const NEAR = 6; // still to earn, before Show all: two rows on a phone

/**
 * One set of radios: yours, then the ones closest to being yours. The rest open from Show all
 * (2026-12-29): each frame comes in four levels, and forty not earned were 3,000px down a phone.
 * `draw(piece)` is its picture; `cols` how the choices are laid out.
 */
function Pieces({ legend, pieces, badges, value, onPick, draw, cols }) {
  const group = useId();
  const [all, setAll] = useState(false);
  // One that needs a badge only a reviewer gives isn't listed until it's given.
  const offered = pieces.filter((p) => !p.needs || badges.some((b) => b.id === p.needs.badge));
  const yours = offered.filter((p) => isHeld(p, badges));
  const rest = closestFirst(offered.filter((p) => !isHeld(p, badges)), badges);
  // One being tried on stays in sight.
  const listed = all ? rest : rest.filter((p, i) => i < NEAR || p.value === value);
  const choice = (p) => {
    const need = !isHeld(p, badges) && needText(p.needs, badges);
    return (
      <label key={p.id} className={cn(CHOICE, value === p.value ? PICKED : PLAIN)}>
        <input type="radio" name={group} aria-label={need ? `${nameOf(p)}. Needs ${need}` : nameOf(p)} checked={value === p.value} onChange={() => onPick(p.value)} className={INPUT} />
        <span className="relative w-full grid place-items-center">
          <span className={cn('w-full grid place-items-center', need && 'opacity-60')}>{draw(p)}</span>
          {need && <span className="absolute top-0 right-0 p-1 rounded-full bg-surface border border-border2 text-muted2"><Lock size={12} strokeWidth={2} aria-hidden="true" /></span>}
        </span>
        {legend !== 'Title' && <span className="text-xs font-medium text-textMain">{p.label}</span>}
        {(need || p.level) && <span className="text-xs text-muted2 text-balance first-letter:uppercase">{need || LEVELS[p.level - 1]}</span>}
        {need && !all && <span aria-hidden="true" className="text-xs text-textMain text-balance">{leftText(p.needs, badges)}</span>}
      </label>
    );
  };
  return (
    <fieldset className="min-w-0 flex flex-col gap-3">
      <legend className="sr-only">{legend}</legend>
      <p className="text-sm text-muted2">{yours.length} of {offered.length} are yours.</p>
      <div className={cn('grid gap-2', cols)}>{yours.map(choice)}</div>
      {rest.length > 0 && (
        <>
          <p className="text-sm text-muted2"><span className="font-semibold">{all || rest.length <= NEAR ? 'Still to earn.' : 'Closest to earning.'}</span> Try any of them on.</p>
          <div className={cn('grid gap-2', cols)}>{listed.map(choice)}</div>
          {rest.length > NEAR && <Button variant="secondary" className="self-start" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show only the closest' : `Show all ${rest.length} still to earn`}</Button>}
        </>
      )}
    </fieldset>
  );
}

const byId = (list) => list.map((p) => ({ ...p, value: p.id }));
const FRAME_CHOICES = [{ id: 'none', label: 'No frame', value: null }, ...byId(FRAMES)];
const PICTURES = ART.map((p) => ({ ...p, value: `art:${p.id}` }));
const SMALL = 'grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))]';
const WIDE = 'grid-cols-[repeat(auto-fill,minmax(9.25rem,1fr))]';
const PLATES = 'grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))]';

export default function Customize({ name, picks, badges, onPick, onMorePictures }) {
  const [kind, setKind] = useState('frame');
  const held = badges.filter((b) => b.level > 0);
  const shown = picks.shownBadges;
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <SegmentedControl label="What to change" options={KINDS} value={kind} onChange={setKind} stackIcons fullWidth />
      {kind === 'frame' && <Pieces legend="Frame" pieces={FRAME_CHOICES} badges={badges} value={picks.frame} onPick={(frame) => onPick({ frame })} cols={SMALL} draw={(p) => <FramedAvatar name={name} avatar={picks.avatar} frame={p.value} className="size-24" />} />}
      {kind === 'banner' && <Pieces legend="Banner" pieces={byId(BANNERS)} badges={badges} value={picks.banner} onPick={(banner) => onPick({ banner })} cols={WIDE} draw={(p) => <BannerThumb id={p.id} />} />}
      {kind === 'picture' && (
        <>
          <Pieces legend="Picture" pieces={PICTURES} badges={badges} value={picks.avatar} onPick={(avatar) => onPick({ avatar })} cols={SMALL} draw={(p) => <Avatar name={name} avatar={p.value} className="!w-20 !h-20" />} />
          <Button variant="secondary" className="self-start" onClick={onMorePictures}>More pictures, your initial or your own photo</Button>
        </>
      )}
      {kind === 'title' && <Pieces legend="Title" pieces={byId(TITLES)} badges={badges} value={picks.title} onPick={(title) => onPick({ title })} cols={PLATES} draw={(p) => <span className="min-h-9 grid place-items-center"><TitlePlate title={p} /></span>} />}
      {kind === 'badges' && (
        <fieldset className="min-w-0 flex flex-col gap-3">
          <legend className="sr-only">Badges on display</legend>
          <p className="text-sm text-muted2">{held.length > 0 ? `Up to ${SHOWN_MAX} badges on your profile. Others see only the ones you pick here.` : 'Your badges can go on display here once you’ve earned one.'}</p>
          <div className={cn('grid gap-2', SMALL)}>
            {held.map((b) => {
              const on = shown.includes(b.id);
              const level = b.single ? null : levelName(b.id, b.level);
              return (
                <label key={b.id} className={cn(CHOICE, on ? PICKED : PLAIN, !on && shown.length >= SHOWN_MAX && 'opacity-50 cursor-not-allowed')}>
                  <input type="checkbox" aria-label={level ? `${b.name}, ${level}` : b.name} checked={on} disabled={!on && shown.length >= SHOWN_MAX} onChange={() => onPick({ shownBadges: on ? shown.filter((id) => id !== b.id) : [...shown, b.id] })} className={INPUT} />
                  <BadgeArt badge={b} className="size-20" />
                  <span className="text-xs font-medium text-textMain">{b.name}</span>
                  {level && <span className="text-xs text-muted2">{level}</span>}
                </label>
              );
            })}
          </div>
          <Button as={Link} to="/progress?tab=achievements" variant="ghost" className="self-start">See every badge</Button>
        </fieldset>
      )}
    </div>
  );
}
