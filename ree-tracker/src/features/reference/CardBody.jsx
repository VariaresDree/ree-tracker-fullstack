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
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { withMathDelimiters } from '../../utils/mathDelimiters';
import { readingText } from '../../utils/readingText';
import { cn } from '../../components/ui';
import { cardAnswer } from './cardAnswer';
import { MathText } from './fastMath';
import { CARRIES_ON, formulaLines, inColumns, looseBrackets, splitSum, stackLines, wrapPieces } from './fastMathText';

/** A symbol, formula, value or unit, with or without its $ delimiters. */
export function CardMath({ value, inline = false, display = false, className }) {
  return <MathText content={withMathDelimiters(value)} inline={inline} display={display} className={className} />;
}

// Lines a little too wide just shrink, all of them by the same amount. Under COMFORT a line
// breaks where a textbook would (stackLines) instead. With nowhere left to break the columns
// go, and then a line shrinks on, to MIN_SCALE, or wraps.
const COMFORT = 0.88;
const MIN_SCALE = 0.8;
// A wrapped line holding a part too long to break shrinks further, for a handful of cards.
const WRAP_SCALE = 0.58;
// Left sides wider than this share of the box leave no room for columns.
const LEFT_SHARE = 0.5;
// Each break is measured again. No group needs this many; a rule that never settles must not freeze the page.
const MAX_PASSES = 12;
const INDENT = 20; // [data-cont]'s, in styles/index.css

// A formula's own width, whatever its box: its parts are laid out in one row. Offsets, not
// getBoundingClientRect, which a flipping card's turn would change.
function widthOf(el) {
  const bases = el?.querySelectorAll('.katex-html > .base');
  if (!bases?.length) return el?.scrollWidth ?? 0;
  const last = bases[bases.length - 1];
  return last.offsetLeft + last.offsetWidth - bases[0].offsetLeft + 1;
}

// Every waiting box measures, then every box changes. One box at a time, each change made the
// browser lay the whole sheet out again for the next to measure: 145 cards froze a phone.
const waiting = new Set();
function fitTogether(box) {
  if (waiting.size === 0) {
    queueMicrotask(() => { // after React's commit, before the browser paints
      const jobs = [...waiting];
      waiting.clear();
      // In one go: React would draw a new break a moment later, and the screen would show the
      // group unfitted until then, on opening and at every turn of a tablet.
      flushSync(() => {
        const boxes = jobs.filter((b) => b.changed());
        boxes.forEach((b) => b.reset());
        const sizes = boxes.map((b) => b.measure());
        boxes.forEach((b, i) => b.apply(sizes[i]));
      });
    });
  }
  waiting.add(box);
}

/**
 * A group of formula lines, set as a textbook sets them: one statement a line, in display
 * style, all one size, with their "=" signs (or arrows, or labels) in one column. Too wide for
 * a phone, the group shrinks a little; then a long line takes a line for each "= …", under the
 * first, or a second line from its "+"; then the columns go and the lines start at one left
 * edge; and past 80% a line wraps like a sentence. Measured after layout, before it is
 * painted, and again when the width or the fonts change.
 * `centre` puts the whole group in the middle of its box; its lines still line up.
 */
export function FitLines({ lines, centre = false, className }) {
  const ref = useRef(null);
  const sig = JSON.stringify(lines);
  // How the lines are broken, for these lines at this width; null: as they came.
  const [broken, setBroken] = useState(null);
  const fitted = broken?.sig === sig ? broken : null;
  const rows = useMemo(() => fitted?.rows ?? JSON.parse(sig).map((tex) => ({ tex })), [fitted, sig]);
  const flat = !!fitted?.flat;
  const columns = useMemo(() => (flat || rows.some((r) => r.wrap) ? null : inColumns(rows.map((r) => r.tex))), [rows, flat]);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    let width = -1;
    const lineEls = [...box.querySelectorAll(':scope > [data-line]')];
    const passes = fitted?.passes ?? 0;
    const set = (next) => setBroken({ sig, flat, passes: passes + 1, ...next });
    const startOver = () => { width = -1; if (fitted) flushSync(() => setBroken(null)); else fitTogether(job); };
    const job = {
      // Only a change of width matters; the heights this sets must not refit. More room
      // than the lines were broken for starts over: a turned phone may need no breaks.
      changed: () => {
        const last = width;
        if (box.clientWidth === last) return false;
        if (last > 0 && box.clientWidth > last && fitted) { setBroken(null); return false; }
        return true;
      },
      reset: () => { box.style.fontSize = ''; lineEls.forEach((line) => { line.style.fontSize = ''; }); },
      measure: () => {
        width = box.clientWidth;
        const parts = lineEls.map((line, i) => (rows[i].wrap ? [0, 0] : columns ? [...line.children].map(widthOf) : [0, widthOf(line) + (rows[i].cont ? INDENT : 0)]));
        return { left: Math.max(0, ...parts.map((p) => p[0])), right: parts.map((p) => p[1]), wrapped: lineEls.map((line, i) => (rows[i].wrap && line.clientWidth ? line.clientWidth / line.scrollWidth : 1)) };
      },
      apply: ({ left, right, wrapped }) => {
        if (!width) return;
        const scaleOf = (i) => width / (left + right[i]);
        const scale = Math.min(1, ...rows.map((row, i) => (row.wrap ? 1 : scaleOf(i))));
        if (scale < COMFORT && passes < MAX_PASSES) {
          if (columns && left > width * LEFT_SHARE) return set({ rows, flat: true });
          const broken = (split, under) => rows.flatMap((row, i) => {
            const parts = !row.wrap && scaleOf(i) < under ? split(row.tex) : null;
            return parts ? parts.map((tex, k) => ({ tex, cont: row.cont || (k > 0 && CARRIES_ON.test(tex)) })) : [row];
          });
          for (const next of [broken(stackLines, COMFORT), broken(splitSum, MIN_SCALE)]) {
            if (next.length > rows.length) return set({ rows: next });
          }
          if (columns) return set({ rows, flat: true }); // full size matters more than the column
          if (scale < MIN_SCALE) return set({ rows: rows.map((row, i) => (scaleOf(i) < MIN_SCALE ? { ...row, wrap: true } : row)) });
        }
        const loose = rows.map((row, i) => (wrapped[i] < MIN_SCALE ? { ...row, tex: looseBrackets(row.tex) } : row));
        if (passes < MAX_PASSES && loose.some((row, i) => row.tex !== rows[i].tex)) return set({ rows: loose });
        if (scale < 1) box.style.fontSize = `${Math.floor(scale * 100) - 1}%`;
        wrapped.forEach((ratio, i) => { if (ratio < 1) lineEls[i].style.fontSize = `${Math.max(WRAP_SCALE * 100, Math.floor(ratio * 100) - 1)}%`; });
        return undefined;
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
  }, [sig, fitted, rows, flat, columns]);
  return (
    <div ref={ref} className={cn('fit-lines', className)} data-columns={columns ? '' : undefined} data-centre={centre || undefined}>
      {rows.map((row, i) => (columns ? (
        <div key={i} data-line={i} className="contents">
          <div data-left="">{columns[i][0] && <CardMath value={columns[i][0]} display />}</div>
          <div><CardMath value={columns[i][1]} display /></div>
        </div>
      ) : (
        <div key={i} data-line={i} data-cont={row.cont || undefined} data-wrap={row.wrap || undefined}>
          {/* The words of a wrapped line in the formula's own letters, like the lines round it. */}
          {row.wrap ? <MathText content={readingText(wrapPieces(row.tex))} className="[font-family:KaTeX_Main,serif] text-[1.08em] [&_.katex]:!text-[1em]" /> : <CardMath value={row.tex} display />}
        </div>
      )))}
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
        'bg-bg border border-border rounded-[var(--radius-default)] min-w-0 text-textMain',
        size === 'lg' ? 'px-3 py-3 text-lg' : 'px-2 py-1.5 text-sm',
        className,
      )}
      data-card-answer=""
    >
      <FitLines centre lines={formulaLines(withMathDelimiters(value))} />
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
