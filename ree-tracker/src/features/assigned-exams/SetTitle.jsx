import { Badge } from '../../components/ui';
import { labelText, setLabel } from './setLabel';
import { seriesText } from './source';

// A set's name as "Algebra · Test", with its review center and season
// ("Coach G · 2026", from CG2026A) as a chip beside it. The `as` element holds only the text, so aria-labelledby targets name
// the set without the chip.
export default function SetTitle({ title, as: Tag = 'p', id, className = '' }) {
  const label = setLabel(title);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Tag id={id} className={`break-words min-w-0 ${className}`.trim()}>{labelText(label)}</Tag>
      {label.series && <Badge tone="neutral">{seriesText(label.series)}</Badge>}
    </div>
  );
}
