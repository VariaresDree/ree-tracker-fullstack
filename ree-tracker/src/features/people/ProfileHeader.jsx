// The top of a profile: banner, framed picture, title and the badges on display. Your own page
// and the card others open both use it. `look` is null until it is known, so the
// starting banner doesn't flash before the one they picked; `frame` is the list's, until then.
import { LEVELS, startingBanner, TITLES } from '@ree/shared/rewards';
import { cn } from '../../components/ui';
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from './FramedAvatar';

export default function ProfileHeader({ uid, name, heading, avatar, frame, look, badges = [], children, className }) {
  const title = look && (TITLES.find((t) => t.id === look.title) ?? TITLES[0]);
  return (
    <div className={cn('flex flex-col min-w-0', className)}>
      <div className="aspect-[16/5] bg-surface2 overflow-hidden rounded-[var(--radius-default)]">
        {look && <img src={`/rewards/banners/${look.banner ?? startingBanner(uid)}.svg`} alt="" width="640" height="200" draggable="false" className="size-full object-cover" />}
      </div>
      <div className="flex gap-3 px-1">
        <FramedAvatar name={name} avatar={avatar} frame={look ? look.frame : frame} className="size-32 -mt-12" ringed />
        <div className="min-w-0 flex-1 pt-3 flex flex-col gap-1">
          {heading}
          {title && <p className="text-sm font-medium text-[var(--accent-text)]">{title.label}</p>}
          {children}
        </div>
      </div>
      {badges.length > 0 && (
        <ul aria-label="Badges on display" className="flex flex-wrap gap-x-4 gap-y-2 px-1 pt-3">
          {badges.map((b) => (
            <li key={b.id} className="flex items-center gap-2 min-w-0">
              <BadgeArt badge={b} className="size-12" />
              <span className="text-xs text-muted2"><span className="block font-semibold text-textMain">{b.name}</span>{b.single ? 'Earned' : LEVELS[b.level - 1]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
