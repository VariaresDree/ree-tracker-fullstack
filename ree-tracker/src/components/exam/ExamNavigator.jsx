// src/components/exam/ExamNavigator.jsx
// Shared horizontal 1-N exam navigator (the Board Simulator's strip), so the
// Gauntlet and the Simulator present the same answering chrome. Pure &
// props-driven — no engine coupling.
//   count         : number of items
//   currentIndex  : active item
//   onSelect(idx) : jump to an item
//   isAnswered(idx) -> bool
//   reviewStateOf(idx) -> 'correct' | 'incorrect' | 'skipped' | null  (review mode)
//   isMarked(idx) -> bool  (bookmark dot; optional)
//   numberOf(idx) -> number  (the item's own number when the strip shows a
//                  filtered subset, e.g. a sitting review's wrong answers)
//   sheet          { letterOf(idx), correctLetterOf?(idx) } — offers a second
//                  view, the PRC answer sheet (A–D bubbles per item)
import { useEffect, useRef, useState } from 'react';
import { Check, X } from '../ui/icons';
import { SegmentedControl } from '../ui';
import { navigatorLabel } from './examAnnouncements';
import { useDragScroll } from '../../hooks/useDragScroll';
import AnswerSheet from './AnswerSheet';

const VIEWS = [{ value: 'strip', label: 'Strip' }, { value: 'sheet', label: 'Answer sheet' }];
// A sitting this long gets "To do": the strip narrowed to unanswered and marked items.
const LONG = 20;

export default function ExamNavigator({ count, currentIndex, onSelect, isAnswered, reviewStateOf, isMarked, numberOf, sheet }) {
  const scrollRef = useRef(null);
  const [view, setView] = useState('strip');
  const [only, setOnly] = useState('all');
  const drag = useDragScroll();
  const canFilter = count > LONG && !reviewStateOf;
  const todo = canFilter ? Array.from({ length: count }, (_, i) => i).filter((i) => !isAnswered?.(i) || !!isMarked?.(i)) : [];
  const indices = canFilter && only === 'todo' ? todo : Array.from({ length: count }, (_, i) => i);

  // Keep the active item centered in the horizontal strip — otherwise on a phone
  // (only ~6 cells visible) the current cell scrolls off-screen past item ~7 and
  // the student loses their place. Mirrors the Board Simulator's behavior.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const activeBtn = container.querySelector(`[data-index="${currentIndex}"]`);
    if (activeBtn) {
      const scrollTarget = activeBtn.offsetLeft - container.offsetWidth / 2 + activeBtn.offsetWidth / 2;
      container.scrollTo?.({ left: scrollTarget, behavior: 'smooth' });
    }
  }, [currentIndex, view]);

  return (
    <div className="bg-surface/80 backdrop-blur-md border border-border2/50 rounded-[var(--radius-lg)] p-4 shadow-sm relative z-10">
      {(sheet || canFilter) && (
        <div className="flex flex-wrap justify-end gap-2 mb-3">
          {canFilter && view === 'strip' && (
            <SegmentedControl
              label="Show items"
              size="sm"
              options={[{ value: 'all', label: `All · ${count}` }, { value: 'todo', label: `To do · ${todo.length}` }]}
              value={only}
              onChange={setOnly}
            />
          )}
          {sheet && <SegmentedControl label="Navigator view" size="sm" options={VIEWS} value={view} onChange={setView} />}
        </div>
      )}
      {sheet && view === 'sheet' ? (
        <AnswerSheet
          count={count}
          currentIndex={currentIndex}
          onSelect={onSelect}
          letterOf={sheet.letterOf}
          correctLetterOf={sheet.correctLetterOf}
          isMarked={isMarked}
          numberOf={numberOf}
        />
      ) : (
      <div ref={scrollRef} {...drag} className="flex overflow-x-auto gap-2.5 pt-1 pb-4 items-center px-2 scroll-smooth [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-track]:bg-surface2/50 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-500/80 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-gray-400">
        {only === 'todo' && canFilter && todo.length === 0 && <p className="text-sm text-muted2 px-1">Every item is answered, and none is marked.</p>}
        {indices.map((idx) => {
          const answered = !!isAnswered?.(idx);
          const isCurrent = idx === currentIndex;
          const reviewState = reviewStateOf?.(idx) ?? null;
          const marked = !!isMarked?.(idx);
          const number = numberOf ? numberOf(idx) : idx + 1;

          // Encode correct/incorrect beyond color (WCAG 1.4.1) with a ✓/✗ glyph
          // + the aria-label.
          let btnClass = 'bg-surface2/30 border-border2/40 text-muted hover:border-textMain/40 hover:text-textMain';
          if (!reviewState) {
            if (answered) btnClass = 'bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] border-[color-mix(in_srgb,var(--accent)_40%,transparent)] text-[var(--accent-text)] font-bold shadow-sm';
            // The accent button's fill and ink: white on the raw accent read 4.35:1.
            if (isCurrent) btnClass = 'bg-[color-mix(in_srgb,var(--accent)_88%,black)] border-[var(--accent)] text-[var(--on-accent)] font-bold elevate-1 scale-110';
          } else if (reviewState === 'skipped') {
            // Quiet, and readable: at 50% opacity the number fell to about 2.5:1.
            btnClass = 'bg-surface/40 border-border2/30 text-muted2';
          } else if (reviewState === 'correct') {
            btnClass = 'bg-[color-mix(in_srgb,var(--accent-success)_10%,transparent)] border-[color-mix(in_srgb,var(--accent-success)_40%,transparent)] text-[var(--accent-success)] font-bold shadow-sm';
          } else {
            btnClass = 'bg-[color-mix(in_srgb,var(--accent-danger)_10%,transparent)] border-[color-mix(in_srgb,var(--accent-danger)_40%,transparent)] text-[var(--accent-danger)] font-bold shadow-sm';
          }
          if (reviewState && isCurrent) btnClass += ' border-[2px] border-textMain scale-110 z-10 opacity-100';

          return (
            <button
              key={idx}
              data-index={idx}
              onClick={() => onSelect?.(idx)}
              aria-label={navigatorLabel({ idx, number, answered, reviewState, marked })}
              aria-current={isCurrent ? 'step' : undefined}
              className={`w-10 h-10 pointer-coarse:w-11 pointer-coarse:h-11 shrink-0 rounded-[var(--radius-default)] border text-xs transition-[color,background-color,border-color,box-shadow,opacity,translate,scale] duration-300 cursor-pointer flex items-center justify-center relative ${btnClass}`}
            >
              {number}
              {reviewState === 'correct' && <Check aria-hidden strokeWidth={3} className="absolute -bottom-1 -left-1 w-3 h-3" style={{ color: 'var(--accent-success)' }} />}
              {reviewState === 'incorrect' && <X aria-hidden strokeWidth={3} className="absolute -bottom-1 -left-1 w-3 h-3" style={{ color: 'var(--accent-danger)' }} />}
              {marked && <div className="absolute -top-1.5 -right-1.5 w-3 h-3 rounded-full border-2 border-surface shadow-sm" style={{ background: 'var(--color-reeAmber)' }}></div>}
            </button>
          );
        })}
      </div>
      )}
    </div>
  );
}
