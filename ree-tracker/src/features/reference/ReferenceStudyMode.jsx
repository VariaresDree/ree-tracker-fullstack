// src/features/reference/ReferenceStudyMode.jsx
// One-at-a-time study stepper for a set of reference cards (a Subject → Topic
// → Subtopic leaf, a search result set, or the cards due for review). The
// grid view is for scanning; this is for the "deep comprehension" case —
// flip, absorb, move on, without the surrounding grid competing for attention.
//
// Spaced repetition: once a card's back has been seen, rate how well you knew
// it — Again, Hard, Good, Easy (or 1–4) — and it comes back for review when
// it's due (each button says when). Rating moves on to the next card. Cards
// used to be flipped and forgotten: nothing brought a formula back before the
// exam. At the end, "Practise these topics" puts the formulas to use: two
// questions on each topic rated (practiseTopics.js).
//
// 2026-12-30: Show answer and the ratings sit in the bar at the foot of the screen,
// as Practice's buttons do. Under a card's back they were a scroll away on a phone,
// for every card. Previous and Next are beside the count.
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { CARD_RATINGS } from '@ree/shared/srs';
import SessionActions from '../../components/exam/SessionActions';
import { Button, EmptyState } from '../../components/ui';
import { CheckCircle2, ChevronLeft, ChevronRight, X } from '../../components/ui/icons';
import Flashcard from './Flashcard';
import UnitsLink from './UnitsLink';
import CardRatingButtons from './CardRatingButtons';
import PractiseTopicsButton from './PractiseTopicsButton';
import { topicsOf } from './practiseTopics';

// A drill passes the rest: `onFinish(rated)` takes over the end, with each `{ card, rating }`;
// `tools` sit under the card; `noteFor(card)` is a line above the ratings; `keysPaused`
// while its scratchpad has the keyboard.
export default function ReferenceStudyMode({ cards, onExit, reviews = null, mode = 'browse', ask = 'formula', onFinish, tools = null, noteFor, keysPaused = false }) {
  const [index, setIndex] = useState(0);
  // The card showing its back, if any: Show answer turns it as a tap on the card does.
  const [flippedId, setFlippedId] = useState(null);
  // Cards whose back has been seen in this session: the ones that can be rated.
  const [seen, setSeen] = useState(() => new Set());
  // The cards rated in this session, for the topics to practise at the end.
  const [ratedCards, setRatedCards] = useState([]);
  const rated = ratedCards.length;
  const [done, setDone] = useState(false);
  // The arrow keys and Escape are handled on the wrapper, so it takes focus
  // when study mode opens; they did nothing until something inside was
  // clicked or tabbed to.
  const wrapperRef = useRef(null);
  useEffect(() => { wrapperRef.current?.focus({ preventScroll: true }); }, []);
  // A new card starts at its top, wherever the last one was scrolled to.
  const firstCard = useRef(true);
  useEffect(() => {
    if (firstCard.current) { firstCard.current = false; return; }
    wrapperRef.current?.scrollIntoView?.({ block: 'start' });
  }, [index]);
  const card = cards[index];
  const atStart = index === 0;
  const atEnd = index === cards.length - 1;
  const canRate = !!reviews && !!card && seen.has(card.id);
  const turn = (flipped) => {
    setFlippedId(flipped ? card.id : null);
    if (flipped) setSeen((prev) => (prev.has(card.id) ? prev : new Set(prev).add(card.id)));
  };

  const goPrev = () => setIndex((i) => Math.max(0, i - 1));
  const goNext = () => setIndex((i) => Math.min(cards.length - 1, i + 1));

  const rateCurrent = (rating) => {
    if (!canRate) return;
    const id = card.id;
    const allRated = [...ratedCards, { card, rating }];
    setRatedCards(allRated);
    if (atEnd && onFinish) onFinish(allRated);
    else if (atEnd) setDone(true);
    else goNext();
    wrapperRef.current?.focus({ preventScroll: true });
    reviews.rate(id, rating).catch(() => toast.error("Couldn't save that rating. Rate the card again."));
  };

  const handleKeyDown = (e) => {
    // A dialog's keys reach here through React's tree: typing 1 in the converter
    // would rate the card, and Escape would leave the session along with the sheet.
    if (keysPaused || e.target.closest?.('[role="dialog"]')) return;
    if (e.key === 'ArrowLeft') goPrev();
    else if (e.key === 'ArrowRight') goNext();
    else if (e.key === 'Escape') onExit();
    else if (canRate && ['1', '2', '3', '4'].includes(e.key)) rateCurrent(CARD_RATINGS[Number(e.key) - 1]);
  };

  if (done) {
    const topics = topicsOf(ratedCards.map((r) => r.card));
    return (
      <EmptyState
        icon={CheckCircle2}
        title={`Done: ${rated} card${rated === 1 ? '' : 's'} rated`}
        description="Each one comes back when it's due. Cards you knew well wait longer; the ones you missed come back tomorrow."
        action={(
          <div className="flex flex-col items-center gap-3">
            {topics.length > 0 && <PractiseTopicsButton topics={topics} />}
            <Button variant={topics.length > 0 ? 'secondary' : 'primary'} onClick={onExit}>Back to formula cards</Button>
          </div>
        )}
      />
    );
  }

  if (!card) return null;

  return (
    <div
      ref={wrapperRef}
      tabIndex={-1}
      role="region"
      aria-label={reviews
        ? 'Study mode: arrow keys move between cards, 1 to 4 rate a flipped card, Escape exits'
        : 'Study mode: arrow keys move between cards, Escape exits'}
      className="flex flex-col items-center gap-4 max-sm:min-h-[calc(100dvh-5rem)] animate-in fade-in outline-hidden scroll-mt-[var(--sticky-top,0.75rem)]"
      onKeyDown={handleKeyDown}
    >
      <div className="w-full flex items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={onExit}>
          <X size={14} strokeWidth={1.75} aria-hidden="true" /> Exit {mode === 'review' ? 'review' : mode === 'drill' ? 'drill' : 'study mode'}
        </Button>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={goPrev} disabled={atStart} aria-label="Previous card"><ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" /></Button>
          <span className="text-sm font-medium tabular-nums text-muted2">{index + 1} / {cards.length}</span>
          <Button variant="ghost" size="sm" onClick={goNext} disabled={atEnd} aria-label="Next card"><ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" /></Button>
        </div>
      </div>

      <div className="w-full max-w-md flex flex-col gap-1">
        <Flashcard
          key={card.id}
          card={card}
          ask={ask}
          flipped={flippedId === card.id}
          onFlip={turn}
        />
        <div className="flex items-center justify-between gap-2 min-w-0">
          {tools}
          {/* With the answer: before it, the units are a hint. */}
          {seen.has(card.id) && <span className="ml-auto"><UnitsLink card={card} /></span>}
        </div>
      </div>

      {!canRate && reviews && <p className="text-xs text-muted2 text-center max-w-md">Say it or write it down first, then rate how well you knew it. It comes back for review when it's due.</p>}
      {canRate && noteFor?.(card) && <p className="text-xs text-muted2 text-center max-w-md">{noteFor(card)}</p>}

      {(canRate || flippedId !== card.id) && (
        <SessionActions className="w-full max-w-md justify-center max-sm:mt-auto">
          {canRate
            ? <CardRatingButtons row={reviews.rowFor(card.id)} onRate={rateCurrent} />
            : <Button size="lg" fullWidth onClick={() => turn(true)}>Show answer</Button>}
        </SessionActions>
      )}
    </div>
  );
}
