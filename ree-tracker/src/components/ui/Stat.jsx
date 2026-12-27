import { useTicker } from '../../motion/useTicker';
import { cn } from './cn';

// Display-typography hero numeric. Animates from previous render to new value,
// and — with `countUp` — from zero on first paint (see useTicker). A value in words
// ("<1") shows as it is: as a number it was nothing, and a chance read 0%.
export function Stat({ value, suffix = '', precision = 0, label, className, countUp = false }) {
  const words = typeof value === 'string' && Number.isNaN(Number(value));
  const live = useTicker(Number(value) || 0, 600, { animateOnMount: countUp });
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      {label && (
        <span className="text-eyebrow">
          {label}
        </span>
      )}
      <span className="text-display text-textMain text-4xl leading-none tabular-nums">
        {words ? value : live.toLocaleString(undefined, { minimumFractionDigits: precision, maximumFractionDigits: precision })}
        {suffix && (
          <span className="text-muted2 text-2xl ml-1 font-sans">{suffix}</span>
        )}
      </span>
    </div>
  );
}
