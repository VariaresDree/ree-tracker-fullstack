// A title, on the plate its badge earns: copper to superconductor by level, jade for a badge
// earned once, rose for one the reviewer gave. A free title is plain words.
import { plateOf } from '@ree/shared/rewards';
import { cn } from '../../components/ui';
import './titlePlate.css';

export default function TitlePlate({ title, as: As = 'span', className }) {
  const plate = plateOf(title);
  if (!plate) return <As className={cn('text-sm font-medium text-[var(--accent-text)]', className)}>{title.label}</As>;
  return <As className={cn('title-plate', className)} data-plate={plate} style={{ borderImageSource: `url(/rewards/plates/${plate}.svg)` }}>{title.label}</As>;
}
