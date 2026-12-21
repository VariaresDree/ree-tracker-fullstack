import { Badge } from '../../components/ui';
import { labelText, setLabel } from './setLabel';

// A set's name as "Algebra · Test", with its series (the review center's
// code, CG2026A) as a chip beside it. The `as` element holds only the text, so aria-labelledby targets name
// the set without the chip.
export default function SetTitle({ title, as: Tag = 'p', id, className = '', series = true }) {
  const label = setLabel(title);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <Tag id={id} className={`break-words min-w-0 ${className}`.trim()}>{labelText(label)}</Tag>
      {series && label.series && <Badge tone="neutral">{label.series}</Badge>}
    </div>
  );
}
