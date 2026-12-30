// src/features/quiz/QuestionCard.jsx
//
// Single shared answer surface — the source of truth for how a question prompt,
// confidence selector, and choice grid look and behave. Used by Active Review
// (per-question reveal), Board Simulator (lock + navigator + post-exam review),
// Gauntlet (distraction-free timed), and Combat (multiplayer). Parents own the
// surrounding chrome (timer, navigator, scratchpad, AI explanation panel) and
// just hand this component a question + selection state.
//
// Why a single component:
//   - Identical hit zones, hotkeys, ARIA, reveal animation across surfaces
//   - One place to honor `prefers-reduced-motion`
//   - One place to enforce the confidence + correctness color semantics
//   - Removes ~300 lines of duplicated JSX from MCQMode/SimulatorActive/Gauntlet

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import LatexRenderer from '../../components/LatexRenderer';
import ReadingMarkdown from '../../components/ReadingMarkdown';
import { readingText } from '../../utils/readingText';
import { FitLines } from '../reference/CardBody';
import { formulaLines } from '../reference/fastMathText';
import { prefersReducedMotion } from '../../motion/presets';
import { answerAnnouncement } from './answerAnnouncement';
import { LETTERS } from './examCopy';
import { shouldIgnoreHotkey } from '../../utils/hotkeys';

const CONFIDENCE_LEVELS = ['LOW', 'MED', 'HIGH'];
const HOTKEY_TO_CONFIDENCE = { q: 'LOW', w: 'MED', e: 'HIGH' };
// A choice that is one matrix: a line can't break inside it, so it is fitted to the row.
const MATRIX = /^\s*\$[^$]*\\begin\{[^$]*\$\s*$/;
const HOTKEY_TO_OPTION_INDEX = { 1: 0, a: 0, 2: 1, b: 1, 3: 2, c: 2, 4: 3, d: 3 };

/**
 * @typedef {Object} QuestionShape
 * @property {string} [text]
 * @property {string} [question]
 * @property {string[]} options
 * @property {string} [answer]
 * @property {string} [subject]
 * @property {string} [subtopic]
 */

/**
 * @param {Object} props
 * @param {QuestionShape} props.question
 * @param {?string} props.selectedOption
 * @param {?('LOW'|'MED'|'HIGH')} [props.confidence]
 * @param {'answering'|'reviewing'} [props.state='answering']
 * @param {boolean} [props.showConfidence=true]   - render the confidence selector row
 * @param {boolean} [props.requireConfidence=false] - block option clicks until confidence picked
 * @param {boolean} [props.hotkeys=false]         - attach window keydown for 1-4 / A-D / Q-W-E
 * @param {?number} [props.index]                 - show "Item N" badge when set
 * @param {function(string):void} props.onSelect
 * @param {function('LOW'|'MED'|'HIGH'):void} [props.onConfidenceChange]
 * @param {function():void} [props.onConfidenceRequiredBlocked] - called when user clicks an option but confidence is required + missing
 * @param {React.ReactNode} [props.headerSlot]    - injected to the right of the eyebrow row
 * @param {string} [props.className]
 * @param {boolean} [props.announce=true]         - speak the graded result through a polite status
 *   region. Off where many cards render already graded at once (CaqResults), which would
 *   otherwise queue an announcement per card.
 * @param {boolean} [props.plainText=false]       - render prompt/options as plain text instead of
 *   through LatexRenderer. Additive and off by default so Active Review, Board Simulator, Gauntlet,
 *   and Combat are unaffected. For third-party content that was never authored as LaTeX/Markdown —
 *   e.g. the offline quiz launcher's imported files — running it through the markdown+KaTeX pipeline
 *   is unnecessary risk for zero benefit; this opts out per-instance instead.
 */
export default function QuestionCard({
  question,
  selectedOption,
  confidence = null,
  state = 'answering',
  showConfidence = true,
  requireConfidence = false,
  hotkeys = false,
  index,
  onSelect,
  onConfidenceChange,
  onConfidenceRequiredBlocked,
  headerSlot,
  className = '',
  plainText = false,
  announce = true,
  arrowsMoveItems = false,
}) {
  const reduceMotion = prefersReducedMotion();
  const isReviewing = state === 'reviewing';

  const prompt = question?.text || question?.question || '';
  const options = question?.options || [];
  const correctAnswer = question?.answer;

  // An answer tapped before a required confidence: the row lights up and says
  // what to do, and focus goes to it (2026-11-13; a red "Pick a confidence
  // level first" toast used to scold the most natural move). Counts taps, so
  // a second tap replays the pulse. Held with its question, like the roving
  // index below: one early tap used to light the row on every question after it.
  const [nudge, setNudge] = useState({ prompt, taps: 0 });
  const nudges = nudge.prompt === prompt ? nudge.taps : 0;
  const confidenceRef = useRef(null);
  const nudging = requireConfidence && !confidence && nudges > 0;

  const handleSelect = useCallback(
    (opt) => {
      if (isReviewing) return;
      if (requireConfidence && !confidence) {
        setNudge((n) => ({ prompt, taps: n.prompt === prompt ? n.taps + 1 : 1 }));
        confidenceRef.current?.querySelector('[role="radio"]')?.focus({ preventScroll: false });
        onConfidenceRequiredBlocked?.();
        return;
      }
      onSelect?.(opt);
    },
    [isReviewing, requireConfidence, confidence, prompt, onSelect, onConfidenceRequiredBlocked],
  );

  // Hotkeys — opt-in so parents that manage their own keyboard (Simulator's
  // arrow-key navigation) don't double-bind. Q/W/E pick confidence, 1-4 / A-D
  // pick options. Skips modifier chords, form fields and open dialogs.
  // An effect event: it reads the latest options and handlers, so the
  // listener is bound once per question state instead of re-bound on every
  // render (parents pass a new onSelect each time).
  const onHotkey = useEffectEvent((e) => {
    // Ctrl/Cmd+C used to pick option C; a key pressed behind a confirm
    // dialog changed the answer underneath it.
    if (shouldIgnoreHotkey(e)) return;
    const key = e.key.toLowerCase();
    if (HOTKEY_TO_CONFIDENCE[key] && onConfidenceChange) {
      onConfidenceChange(HOTKEY_TO_CONFIDENCE[key]);
      return;
    }
    const idx = HOTKEY_TO_OPTION_INDEX[key];
    if (idx != null && options[idx] != null) handleSelect(options[idx]);
  });
  useEffect(() => {
    if (!hotkeys || isReviewing) return undefined;
    const onKey = (e) => onHotkey(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hotkeys, isReviewing]);

  const announcement = answerAnnouncement({ isReviewing, selectedOption, correctAnswer, options });

  const subjectLabel = useMemo(() => {
    if (!question?.subject) return null;
    // The zero-width space lets "Quantities/units/constants" break at its slashes.
    return (question.subtopic ? `${question.subject} › ${question.subtopic}` : question.subject).replaceAll('/', '/\u200b');
  }, [question?.subject, question?.subtopic]);

  // Roving-tabindex radiogroup: only one option sits in the Tab order; Arrow/
  // Home/End move focus between choices (the proper ARIA radiogroup pattern,
  // which the plain-buttons grid lacked). Selection stays on Enter/Space (native
  // button activation) rather than firing on arrow — in this app selecting an
  // option COMMITS the answer, so auto-selecting on navigation would lock it in
  // by accident.
  const optionRefs = useRef([]);
  // Held with its question: a new prompt starts on the first option without
  // a reset effect.
  const [roving, setRoving] = useState({ prompt, index: 0 });
  const activeOption = roving.prompt === prompt ? roving.index : 0;
  const setActiveOption = (index) => setRoving({ prompt, index });

  const onOptionsKeyDown = (e) => {
    // Arrow-key roving stays live in review mode — it only MOVES FOCUS, never
    // selects (activation is separately no-op'd below via isReviewing), so
    // it's safe to leave on. Without this, `disabled` used to remove every
    // option from the tab order in review mode wholesale; even after
    // switching to aria-disabled (below), the roving pattern's tabIndex=-1 on
    // every non-active option would still leave only ONE option keyboard-
    // reachable — a user could Tab to the group but never Arrow through the
    // rest to hear which one was actually correct.
    if (options.length === 0) return;
    // Where left and right change the question, they do only that: they also
    // moved along the choices here, so one key press did both. Clicking a choice
    // leaves focus on it, so this is the ordinary case, not a keyboard-only one.
    // Up and down still move between the choices.
    if (arrowsMoveItems && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    const count = options.length;
    let next = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (activeOption + 1) % count;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (activeOption - 1 + count) % count;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = count - 1;
    if (next == null) return;
    e.preventDefault();
    setActiveOption(next);
    optionRefs.current[next]?.focus();
  };

  // A pick the learner can still change comes first, then how sure they are of it,
  // and the choices stay close under the question. Where a pick commits the answer
  // (requireConfidence), the rating has to come before it. A blank rating is
  // left out of calibration, so the row asks once something is picked.
  // A rating given first stays where it is once answered: taking the row away
  // pulled the choices up under the finger that had just picked one.
  const needsRating = !requireConfidence && selectedOption != null && !confidence;
  const rated = isReviewing && requireConfidence && !!confidence;
  const confidenceRow = showConfidence && (!isReviewing || rated) && (
    <fieldset
      ref={confidenceRef}
      data-nudged={nudging ? 'true' : undefined}
      className="border-0 p-0 m-0"
    >
      <legend className="text-eyebrow mb-2 flex items-center gap-2">
        Confidence
        {/* The amber text form, opaque: a 70%-alpha amber read under 4.5:1. */}
        {requireConfidence && !nudging && !rated && <span className="normal-case font-bold ml-1" style={{ color: 'var(--color-reeAmber-text)' }}>(required)</span>}
        {/* Always mounted, so a screen reader hears it when it fills. */}
        <span aria-live="polite" className="normal-case font-bold ml-1" style={{ color: 'var(--accent-text)' }}>
          {nudging ? 'Pick how sure you are first' : ''}
        </span>
        {needsRating && <span className="normal-case font-bold ml-1" style={{ color: 'var(--color-reeAmber-text)' }}>How sure are you?</span>}
      </legend>
      <div
        className={`grid grid-cols-3 gap-2 rounded-[var(--radius-default)] ${nudging ? `outline-2 outline-solid outline-offset-4 outline-[var(--accent-text)] confidence-nudge-${nudges % 2}` : ''}`}
        role="radiogroup"
        aria-label="Confidence level"
      >
        {CONFIDENCE_LEVELS.map((level, i) => {
          const isSelected = confidence === level;
          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-disabled={rated}
              onClick={() => { if (!rated) onConfidenceChange?.(level); }}
              className={`min-h-11 py-2 rounded-[var(--radius-default)] border text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-[color,background-color,border-color] duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-color)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${
                rated
                  ? `cursor-default ${isSelected ? 'bg-surface3 border-border text-textMain' : 'border-border2/30 text-muted2'}`
                  : isSelected
                  ? 'cursor-pointer bg-surface3 border-textMain text-textMain'
                  : needsRating
                    ? 'cursor-pointer bg-surface2/30 border-[color-mix(in_srgb,var(--color-reeAmber)_60%,transparent)] text-muted hover:text-textMain hover:bg-surface2'
                    : 'cursor-pointer bg-surface2/30 border-border2/50 text-muted hover:border-textMain/40 hover:text-textMain hover:bg-surface2'
              }`}
            >
              {level}
              {/* The button's own colour, not 30% of it (1.3:1). */}
              <span className="text-micro font-mono font-normal hidden sm:inline pointer-coarse:hidden">
                [{['Q', 'W', 'E'][i]}]
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className={`flex flex-col gap-5 relative z-10 ${className}`}>
      {/* Grading changes colours and each option's sr-only state, but a
          screen-reader user would have to go looking for it. Always mounted,
          so the change is what gets announced. */}
      {announce && <p role="status" className="sr-only">{announcement}</p>}

      {/* Eyebrow: Item N + subject/subtopic + optional header slot. On a phone the
          topic wraps beside the actions rather than taking a row of its own; it
          drops above them only when they leave it no room (a mock's five). */}
      {(index != null || subjectLabel || headerSlot) && (
        <div className="flex items-start justify-between gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap min-w-0 grow basis-24 sm:grow-0 sm:basis-auto">
            {index != null && (
              <span className="text-eyebrow bg-surface2/50 border border-border2 px-2 py-0.5 rounded-[var(--radius-sm)]">
                Item {index + 1}
              </span>
            )}
            {subjectLabel && (
              <span
                className="text-eyebrow px-2 sm:px-3 py-1 rounded-[var(--radius-sm)] border min-w-0 max-w-full [overflow-wrap:anywhere]"
                style={{
                  color: 'var(--accent-signal)',
                  background: 'color-mix(in srgb, var(--accent-signal) 10%, transparent)',
                  borderColor: 'color-mix(in srgb, var(--accent-signal) 25%, transparent)',
                }}
              >
                <span className="max-sm:font-sans max-sm:normal-case max-sm:tracking-normal max-sm:hyphens-auto">{subjectLabel}</span>
              </span>
            )}
          </div>
          {headerSlot}
        </div>
      )}

      {/* Prompt */}
      <div className="reading text-lg sm:text-xl font-semibold text-textMain leading-relaxed overflow-x-auto math-scroll-mobile [&_p]:!m-0 [&_.katex-display]:!m-0 [&_.katex-display]:!py-0">
        {plainText ? <div className="whitespace-pre-wrap break-words">{prompt}</div> : <ReadingMarkdown text={prompt} />}
      </div>

      {requireConfidence && confidenceRow}

      {/* Options A–D */}
      <div className="flex flex-col gap-2.5 sm:gap-3 scroll-mt-[calc(var(--sticky-top,0.75rem)+4rem)] scroll-mb-[calc(var(--bottom-bar-h,0px)+var(--fab-space,0px)+5rem)]" role="radiogroup" aria-label="Answer choices" onKeyDown={onOptionsKeyDown}>
        {options.map((opt, i) => (
          <OptionRow
            key={i}
            opt={opt}
            letter={LETTERS[i] || String.fromCharCode(65 + i)}
            isSelected={selectedOption === opt}
            isCorrectAnswer={correctAnswer != null && opt === correctAnswer}
            isReviewing={isReviewing}
            onClick={() => handleSelect(opt)}
            reduceMotion={reduceMotion}
            tabIndex={i === activeOption ? 0 : -1}
            innerRef={(el) => { optionRefs.current[i] = el; }}
            plainText={plainText}
          />
        ))}
      </div>

      {!requireConfidence && confidenceRow}
    </div>
  );
}

function OptionRow({ opt, letter, isSelected, isCorrectAnswer, isReviewing, onClick, reduceMotion, tabIndex, innerRef, plainText }) {
  // Visual semantics:
  //   answering + selected      → blue ring (locked-in choice)
  //   answering + idle          → muted hover
  //   reviewing + correct       → green (always shown; even if user didn't pick it)
  //   reviewing + wrongly-picked → red strikethrough
  //   reviewing + neither       → dimmed
  let stateClass =
    'bg-surface2/40 border-border2/50 hover:border-[color-mix(in_srgb,var(--accent)_50%,transparent)] hover:bg-surface3/50 text-textMain cursor-pointer';
  // The letter is part of the option's name: full --text-muted, not the
  // 60% tint it was (2:1 on the option row), and the body text on hover
  // (the accent text read 4.4:1 on sakura's hover tint).
  let letterColor = 'text-muted group-hover:text-textMain';
  let icon = null;
  // Colour + icon convey this visually, but aria-checked only reports what the
  // user PICKED — a screen-reader user in review mode had no way to learn which
  // option was actually correct. Announced via sr-only below.
  let srState = null;

  if (!isReviewing && isSelected) {
    stateClass =
      'bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] border-[color-mix(in_srgb,var(--accent)_60%,transparent)] text-textMain font-semibold';
    letterColor = 'text-[var(--accent-text)]';
  } else if (isReviewing) {
    if (isCorrectAnswer) {
      stateClass =
        'bg-[color-mix(in_srgb,var(--accent-success)_12%,var(--bg-surface))] border-[color-mix(in_srgb,var(--accent-success)_60%,transparent)] text-[var(--accent-success)] font-bold cursor-default';
      letterColor = 'text-[var(--accent-success)]';
      icon = <CheckIcon />;
      srState = isSelected ? 'Correct answer — you selected this' : 'Correct answer';
    } else if (isSelected) {
      stateClass =
        'bg-[color-mix(in_srgb,var(--accent-danger)_12%,var(--bg-surface))] border-[color-mix(in_srgb,var(--accent-danger)_50%,transparent)] text-[var(--accent-danger)] font-semibold cursor-default';
      letterColor = 'text-[var(--accent-danger)]';
      icon = <XIcon />;
      srState = 'Incorrect — you selected this';
    } else {
      // Quieter than the answer, and still readable: these are worth reading in
      // a review, and at 40% opacity they fell far under 4.5:1.
      stateClass = 'bg-surface/10 border-border2/20 text-muted2 cursor-not-allowed';
      letterColor = 'text-muted2';
    }
  }

  const scaleClass = !reduceMotion && isSelected ? 'scale-[1.005]' : '';
  const hoverLift = !reduceMotion && !isReviewing && !isSelected ? 'hover:-translate-y-0.5 hover:shadow-lg' : '';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={isSelected}
      // aria-disabled, NOT the native `disabled` attribute: a disabled button
      // is pulled out of the tab order entirely, so a keyboard/screen-reader
      // user could no longer reach ANY option once review started — meaning
      // they'd never hear the sr-only correct/incorrect state at all.
      // Activation is still correctly blocked: onClick -> handleSelect
      // already no-ops when isReviewing (see the click handler above).
      aria-disabled={isReviewing}
      onClick={onClick}
      ref={innerRef}
      tabIndex={tabIndex}
      className={`group px-3.5 py-3 sm:px-5 sm:py-4 min-h-12 gap-3 text-base rounded-[var(--radius-lg)] border text-left flex items-center w-full transition-[color,background-color,border-color,box-shadow,translate,scale] duration-200 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--focus-ring-color)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)] ${stateClass} ${scaleClass} ${hoverLift}`}
    >
      {/* The name keeps "A." for a screen reader; the chip already reads as a letter. */}
      <span className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full border border-current font-bold font-mono text-sm transition-colors duration-200 ${letterColor}`}>
        {letter}<span className="sr-only">.</span>
      </span>
      <div className="reading flex-1 min-w-0 flex items-center overflow-x-auto math-scroll-mobile !pb-0 [&_p]:!m-0 [&_.katex-display]:!m-0 [&_.katex-display]:!py-0">
        {plainText ? <div className="whitespace-pre-wrap break-words">{opt}</div> : MATRIX.test(opt) ? <FitLines lines={formulaLines(opt)} className="flex-1" /> : <LatexRenderer content={readingText(opt)} still />}
      </div>
      {srState && <span className="sr-only">{srState}</span>}
      {icon && <div className={`sm:ml-4 ${!reduceMotion ? 'animate-in zoom-in duration-200' : ''}`}>{icon}</div>}
    </button>
  );
}

function CheckIcon() {
  return (
    <div
      className="w-7 h-7 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 shadow-sm"
      style={{ background: 'var(--accent-success)' }}
      aria-hidden="true"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </div>
  );
}

function XIcon() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
      style={{ color: 'var(--accent-danger)' }}
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}
