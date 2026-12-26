// A badge's picture at a level (public/rewards/medals, drawn by scripts/rewards/badges.mjs).
// Not earned yet (`dim`): without its colour. Decoration: the name is beside it.
import { cn } from '../../components/ui';

export default function BadgeArt({ badge, level = badge.level, dim = badge.level === 0 && level === 0, className }) {
  return (
    <img
      src={`/rewards/medals/${badge.id}-${Math.max(1, level)}.svg`} alt="" aria-hidden="true" width="200" height="200" loading="lazy" draggable="false"
      className={cn('shrink-0 object-contain', dim && 'grayscale opacity-60', className)}
    />
  );
}
