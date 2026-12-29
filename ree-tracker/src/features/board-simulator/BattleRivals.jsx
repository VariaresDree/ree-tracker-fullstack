// src/features/board-simulator/BattleRivals.jsx
//
// The other players while you answer: how many are ahead of you, then each one's count, in
// one line that scrolls sideways. It was a card of chips that wrapped, and gained one with
// each player's first answer: with twelve others it filled half a phone, and moved the
// question down as you read it.
import { useRef } from 'react';
import { fadeMask, useScrollFades } from '../../components/ui/scrollFade';

export default function BattleRivals({ rivals, answered }) {
  const strip = useRef(null);
  const { fade, onScroll } = useScrollFades(strip);
  if (rivals.length === 0) return null;
  const ahead = rivals.filter((r) => r.finished || r.itemsAnswered > answered).length;
  return (
    <section aria-label="Other players" className="flex items-center gap-3 min-w-0 -my-2">
      <p className="shrink-0 text-xs text-muted2">
        <span className="font-semibold text-textMain tabular-nums">{ahead}</span> of {rivals.length} ahead
      </p>
      {/* A strip that scrolls has to be reachable by keyboard. */}
      <ul
        ref={strip}
        onScroll={onScroll}
        tabIndex={0}
        aria-label="Answers given by each"
        className="flex gap-2 min-w-0 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[var(--radius-sm)]"
        style={fadeMask(fade)}
      >
        {rivals.map((r) => (
          <li key={r.id} className="shrink-0 inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-full border border-border bg-surface2 text-xs">
            <span className="text-textMain truncate max-w-[7rem]">{r.displayName}</span>
            <span className="tabular-nums text-muted2">{r.finished ? 'done' : r.itemsAnswered}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
