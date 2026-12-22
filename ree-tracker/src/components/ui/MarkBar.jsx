// A bar with a line drawn on it: a figure against the mark it has to reach (a
// topic against the 70% pass mark, a pace against the board's). Decoration:
// what it shows is always in words beside it.
//   mark   where the line goes; `floor` a second, fainter one
//   low, high   a likely range behind the bar
export function MarkBar({ value, max = 100, mark, floor, low, high, fill }) {
  const at = (n) => `${Math.min(100, Math.max(0, (n / max) * 100))}%`;
  return (
    <span className="relative block h-2 rounded-full bg-surface3" aria-hidden="true">
      {low != null && high != null && (
        <span className="absolute inset-y-0 rounded-full opacity-25" style={{ left: at(low), width: at(Math.max(1, high - low)), background: fill }} />
      )}
      <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 motion-reduce:transition-none" style={{ width: at(value), background: fill }} />
      {floor != null && <span className="absolute -top-0.5 -bottom-0.5 w-px bg-[var(--text-muted)]" style={{ left: at(floor) }} />}
      {mark != null && <span className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[var(--text-main)]" style={{ left: at(mark) }} />}
    </span>
  );
}
