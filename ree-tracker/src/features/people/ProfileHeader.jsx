// The top of a profile: banner, framed picture, title and the badges on display. Your own page
// and the card others open both use it. `look` is null until it is known, so the
// starting banner doesn't flash before the one they picked; `frame` is the list's, until then.
import { levelName, plateOf, startingBanner, TITLES } from '@ree/shared/rewards';
import { cn } from '../../components/ui';
import BadgeArt from '../achievements/BadgeArt';
import FramedAvatar from './FramedAvatar';
import TitlePlate from './TitlePlate';

export default function ProfileHeader({ uid, name, heading, avatar, frame, look, badges = [], children, className }) {
  const title = look && (TITLES.find((t) => t.id === look.title) ?? TITLES[0]);
  const plate = title && !!plateOf(title); // wide, so it has a row of its own
  return (
    <div className={cn('flex flex-col min-w-0', className)}>
      <div className="aspect-[16/5] bg-surface2 overflow-hidden rounded-[var(--radius-default)]">
        {look && <img src={`/rewards/banners/${look.banner ?? startingBanner(uid)}.svg`} alt="" width="640" height="200" draggable="false" className="size-full object-cover" />}
      </div>
      <div className="flex gap-3 px-1">
        <FramedAvatar name={name} avatar={avatar} frame={look ? look.frame : frame} className="size-32 -mt-12" ringed />
        <div className="min-w-0 flex-1 pt-3 flex flex-col gap-1">
          {heading}
          {title && !plate && <TitlePlate as="p" title={title} />}
          {children}
        </div>
      </div>
      {plate && <p className="px-1 pt-2"><TitlePlate title={title} /></p>}
      {badges.length > 0 && (
        <div className="@container">
        <ul aria-label="Badges on display" className="grid grid-cols-5 gap-1 px-1 pt-3">
          {badges.map((b) => (
            <li key={b.id} className="flex flex-col items-center gap-0.5 min-w-0 text-center">
              <BadgeArt badge={b} className="w-full h-auto max-w-16" />
              {/* A narrow card has room for the pictures only. */}
              <span className="@max-xs:sr-only text-micro leading-tight font-semibold text-textMain text-balance">{b.name}</span>
              <span className="@max-xs:sr-only text-micro leading-tight text-muted2">{b.single ? 'Earned' : levelName(b.id, b.level)}</span>
            </li>
          ))}
        </ul>
        </div>
      )}
    </div>
  );
}
