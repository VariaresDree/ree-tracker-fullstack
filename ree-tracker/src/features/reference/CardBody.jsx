// src/features/reference/CardBody.jsx
//
// One layout for what a formula card says, on the back of a card and on the print
// sheet: the formula or value, its result's unit, what each symbol is, what it's
// for, and the board tip. Every math field goes through CardMath, so nothing shows
// its source: the sheet used to print `$\text{V}$` as text.
//
// 2026-11-18: math is drawn by MathText (fastMath.jsx), not a Markdown pipeline
// per string, and a formula that packs several results into one line is shown
// one result per line (FormulaWell), so it fits a phone instead of scrolling.
// "Where" puts each unit after its meaning, two columns instead of three.
//
// On the sheet this is black on white because printFormulas.css resets the theme's
// colours inside it, not because of anything here.
import { useLayoutEffect, useRef, useState } from 'react';
import { withMathDelimiters } from '../../utils/mathDelimiters';
import { readingText } from '../../utils/readingText';
import { cn } from '../../components/ui';
import { cardAnswer } from './cardAnswer';
import { MathText } from './fastMath';
import { CARRIES_ON, formulaLines, looseBrackets, stackLines, wrapPieces } from './fastMathText';

/** A symbol, formula, value or unit, with or without its $ delimiters. */
export function CardMath({ value, inline = false, display = false, className }) {
  return <MathText content={withMathDelimiters(value)} inline={inline} display={display} className={className} />;
}

// A line a little too wide just shrinks. Under COMFORT it breaks where a textbook would
// (stackLines) instead, and only a line with nowhere to break shrinks on, to MIN_SCALE.
const COMFORT = 0.88;
const MIN_SCALE = 0.7;
// A wrapped line holding a part too long to break shrinks further, for a handful of cards.
const WRAP_SCALE = 0.58;

// Every waiting box measures, then every box changes. One box at a time, each change made the
// browser lay the whole sheet out again for the next to measure: 145 cards froze a phone.
const waiting = new Set();
function fitTogether(box) {
  if (waiting.size === 0) {
    queueMicrotask(() => { // after React's commit, before the browser paints
      const boxes = [...waiting].filter((b) => b.changed());
      waiting.clear();
      boxes.forEach((b) => b.reset());
      const ratios = boxes.map((b) => b.measure());
      boxes.forEach((b, i) => b.apply(ratios[i]));
    });
  }
  waiting.add(box);
}

/**
 * Formula lines that fit their box: each is drawn in display style (full-size
 * fractions); one too wide for a phone shrinks a little, then takes a line for
 * each "= …", then shrinks to 70%, and past that wraps after = and + like a
 * sentence. Measured after layout, and again when the width or the fonts change.
 * `data-cont` marks a line that carries on from the one above, `data-wrap` one
 * that wraps, for a left-aligned sheet to indent.
 */
export function FitLines({ lines, className }) {
  const ref = useRef(null);
  const sig = lines.join('\n');
  // How the lines are broken, for these lines at this width; null: as they came.
  const [broken, setBroken] = useState(null);
  const rows = broken?.sig === sig ? broken.rows : null;
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    let width = -1;
    const lineEls = [...box.querySelectorAll(':scope > [data-line]')];
    const now = rows ?? sig.split('\n').map((tex) => ({ tex }));
    const startOver = () => { width = -1; if (rows) setBroken(null); else fitTogether(job); };
    const job = {
      // Only a change of width matters; the heights this sets must not refit. More room
      // than the lines were broken for starts over: a turned phone may need no breaks.
      changed: () => {
        const last = width;
        if (box.clientWidth === last) return false;
        if (last > 0 && box.clientWidth > last && rows) { setBroken(null); return false; }
        return true;
      },
      reset: () => lineEls.forEach((line) => { line.style.fontSize = ''; }),
      measure: () => {
        width = box.clientWidth;
        return lineEls.map((line, i) => {
          const el = now[i]?.wrap ? line : line.querySelector('.katex-display');
          return el?.clientWidth ? el.clientWidth / el.scrollWidth : 1;
        });
      },
      apply: (ratios) => {
        let changed = false;
        const next = now.flatMap((row, i) => {
          const ratio = ratios[i];
          if (ratio >= 1) return [row];
          if (row.wrap) {
            const loose = ratio < MIN_SCALE ? looseBrackets(row.tex) : row.tex;
            if (loose !== row.tex) { changed = true; return [{ ...row, tex: loose }]; }
            lineEls[i].style.fontSize = `${Math.max(WRAP_SCALE * 100, Math.floor(ratio * 100) - 1)}%`;
            return [row];
          }
          const stacked = ratio < COMFORT ? stackLines(row.tex) : null;
          if (stacked) {
            changed = true;
            return stacked.map((tex, k) => ({ tex, cont: row.cont || (k > 0 && CARRIES_ON.test(tex)) }));
          }
          if (ratio >= MIN_SCALE) {
            lineEls[i].style.fontSize = `${Math.floor(ratio * 100) - 1}%`;
            return [row];
          }
          changed = true;
          return [{ ...row, wrap: true }];
        });
        if (changed) setBroken({ sig, rows: next });
      },
    };
    const fit = () => fitTogether(job);
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(box);
    // KaTeX's fonts load when a formula first needs them, and change every width.
    document.fonts?.addEventListener?.('loadingdone', startOver);
    return () => {
      ro?.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', startOver);
      waiting.delete(job);
    };
  }, [sig, rows]);
  return (
    <div ref={ref} className={cn('flex flex-col min-w-0 [&_.katex-display]:!my-0 [&_.katex-display]:!py-1', className)}>
      {(rows ?? lines.map((tex) => ({ tex }))).map((row, i) => (
        <div key={i} data-line={i} data-cont={row.cont || undefined} data-wrap={row.wrap || undefined} className="min-w-0 overflow-x-auto overflow-y-hidden [scrollbar-width:thin] [overflow-wrap:anywhere]">
          {/* The words of a wrapped line in the formula's own letters, like the lines round it. */}
          {row.wrap ? <MathText content={readingText(wrapPieces(row.tex))} className="[font-family:KaTeX_Main,serif] text-[1.08em] [&_.katex]:!text-[1em]" /> : <CardMath value={row.tex} display />}
        </div>
      ))}
    </div>
  );
}

/**
 * The formula (or a constant's value) in its well, one result per line, each
 * fitted to the width (FitLines). `size` 'lg' on a card, 'sm' on a sheet.
 */
export function FormulaWell({ value, size = 'lg', className }) {
  return (
    <div
      className={cn(
        'bg-bg border border-border rounded-[var(--radius-default)] min-w-0 text-center text-textMain',
        size === 'lg' ? 'px-3 py-3 text-lg' : 'px-2 py-1.5 text-sm',
        className,
      )}
      data-card-answer=""
    >
      <FitLines lines={formulaLines(withMathDelimiters(value))} className={size === 'lg' ? 'gap-1.5' : 'gap-1'} />
    </div>
  );
}

// A few live rows hold the string "null".
const unitOf = (v) => (v.unit && v.unit !== 'null' ? v.unit : null);

function WhereRows({ variables }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 items-baseline text-fluid-sm" data-card-where="">
      {variables.map((v) => (
        <div key={v.symbol} className="contents">
          <dt className="font-bold text-[var(--accent-text)] text-right"><CardMath value={v.symbol} inline /></dt>
          <dd className="text-textMain min-w-0 [overflow-wrap:anywhere]">
            <MathText content={v.meaning} inline />
            {unitOf(v) && <span className="text-muted2 whitespace-nowrap"> (<CardMath value={unitOf(v)} inline />)</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * `compact`, for the print sheet: the formula's own well, and no line on what it's for.
 * `withAnswer={false}`, for a formula sheet row that already shows the formula: only
 * what's under it (a constant's defining formula, the symbols, what it's for, the tip).
 */
export default function CardBody({ card, compact = false, withAnswer = true }) {
  const variables = Array.isArray(card.variables) ? card.variables.filter((v) => v?.symbol) : [];
  const answer = cardAnswer(card);
  const isConstant = card.kind === 'constant';
  // A formula's valueUnit is its result's unit. A constant's is its value, shown above.
  const resultUnit = !isConstant && card.formulaLatex && card.valueUnit;
  const definedBy = isConstant && card.valueUnit && card.formulaLatex;

  return (
    <div className={cn('flex flex-col min-w-0', compact ? 'gap-2' : 'gap-4')}>
      {!withAnswer && definedBy && (
        <div className="text-fluid-base text-textMain min-w-0 [overflow-wrap:anywhere]"><CardMath value={card.formulaLatex} /></div>
      )}
      {withAnswer && answer && (
        <div>
          <FormulaWell value={answer} size={compact ? 'sm' : 'lg'} />
          {resultUnit && (
            <p className="mt-1 text-sm text-muted2 text-right">Result in <CardMath value={card.valueUnit} inline /></p>
          )}
          {!resultUnit && !isConstant && card.dimensionless && (
            <p className="mt-1 text-sm text-muted2 text-right">No unit</p>
          )}
          {definedBy && (
            <div className="mt-1 text-sm text-muted2 text-right min-w-0 [overflow-wrap:anywhere]"><CardMath value={card.formulaLatex} /></div>
          )}
        </div>
      )}

      {variables.length > 0 && (
        <div className="min-w-0">
          <div className="text-label mb-1">Where</div>
          <WhereRows variables={variables} />
        </div>
      )}

      {!compact && card.description && (
        <div>
          <div className="text-label mb-1">What it’s for</div>
          {/* Not CardMath: a description carries its own $…$ pairs, and wrapping
              the whole string would turn a sentence into one math block. */}
          <div className="reading text-fluid-sm text-textMain [overflow-wrap:anywhere]">
            <MathText content={readingText(card.description)} />
          </div>
        </div>
      )}

      {card.purposeExamTip && (
        <div
          className={cn('rounded-[var(--radius-default)] border', compact ? 'px-2 py-1.5' : 'p-3')}
          style={{
            background: 'color-mix(in srgb, var(--color-reeAmber) 8%, transparent)',
            borderColor: 'color-mix(in srgb, var(--color-reeAmber) 30%, transparent)',
          }}
        >
          <div className="text-label mb-1" style={{ color: 'var(--color-reeAmber-text)' }}>Board tip</div>
          <div className="reading text-fluid-sm text-textMain [overflow-wrap:anywhere]">
            <MathText content={readingText(card.purposeExamTip)} />
          </div>
        </div>
      )}
    </div>
  );
}
