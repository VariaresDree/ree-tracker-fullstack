// A badge's picture at a level (public/rewards/badges, drawn by scripts/rewards/badges.mjs).
// Not earned yet: the first level's, without its colour. Decoration: the name is beside it.
import { cn } from '../../components/ui';

export default function BadgeArt({ badge, level = badge.level, className }) {
  return (
    <img
      src={`/rewards/badges/${badge.id}-${Math.max(1, level)}.svg`} alt="" aria-hidden="true" width="200" height="200" loading="lazy" draggable="false"
      className={cn('shrink-0 object-contain', badge.level === 0 && level === 0 && 'grayscale opacity-45', className)}
    />
  );
}
