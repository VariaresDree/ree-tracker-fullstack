// src/features/lessons/LessonSection.jsx
//
// One subtopic of a lesson: In short, the discussion with its tables and
// figures, Remember, key formulas, worked examples a step at a time, the
// traps, Check yourself, and what to do next. TopicLesson lays them out, a page
// each or all on one.
import { Suspense, useState } from 'react';
import { lazy } from '../../utils/lazyWithRetry';
import { Badge, Button, Card, Disclosure, Skeleton } from '../../components/ui';
import { Check, CheckCircle2, ChevronUp, Lightbulb, RotateCcw, TriangleAlert } from '../../components/ui/icons';
import LatexRenderer from '../../components/LatexRenderer';
import ErrorBoundary from '../../components/ErrorBoundary';
import { readingText } from '../../utils/readingText';
import { FitLines } from '../reference/CardBody';
import { formulaLines } from '../reference/fastMathText';
import { FormulaList } from '../reference/QuickSheet';
import { anchorOf, CONTENTS } from './lessonContent';

// A lesson's drawings (the kit, and the Shapes drawings), lazy, so only lessons
// that show a figure fetch them.
const LessonFigure = lazy(() => import('./figures/LessonFigure'));

// A key-formulas list this short is part of the reading; a longer one folds.
const OPEN_FORMULAS = 6;
const tint = (colour, fill = 8, edge = 35) => ({
  background: `color-mix(in srgb, ${colour} ${fill}%, transparent)`,
  borderColor: `color-mix(in srgb, ${colour} ${edge}%, transparent)`,
});

// The legacy `figures`: the drawings of Units and tools › Shapes, two to a row on a phone.
function Figures({ list }) {
  return (
    <Suspense fallback={<Skeleton className="h-32 w-full max-w-[15rem]" />}>
      <div className={`${list.length > 1 ? 'grid grid-cols-2 justify-items-center' : 'flex justify-center'} sm:flex sm:flex-wrap sm:justify-center items-end gap-x-4 sm:gap-x-6 gap-y-3 text-textMain`}>
        {list.map((f) => (
          <div key={`${f.figure}${f.n ?? ''}`} className="min-w-0 w-full max-w-[15rem]"><LessonFigure {...f} /></div>
        ))}
      </div>
    </Suspense>
  );
}

// A drawing in the discussion: framed, numbered and captioned.
function Figure({ spec, number }) {
  const { caption, ...drawing } = spec;
  return (
    <figure className="group/figure flex flex-col items-center gap-2 w-full rounded-[var(--radius-default)] border border-border bg-surface2/40 p-3 sm:p-4 text-textMain">
      {/* A drawing that can't be drawn costs the figure, never the lesson. */}
      <ErrorBoundary name="This figure">
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <div className="w-full max-w-[34rem] mx-auto flex justify-center min-w-0"><LessonFigure {...drawing} /></div>
        </Suspense>
      </ErrorBoundary>
      <figcaption className="text-sm text-muted2 text-center">
        <span className="font-semibold text-textMain">Figure {number}</span>{/* Written for the lesson's own numbers, so it steps aside once a moving drawing is moved. */}
        {caption && <span className="group-has-[[data-moved]]/figure:hidden"> · {caption}</span>}
      </figcaption>
    </figure>
  );
}

// A formula on a line of its own. The capture makes split() give text, formula, text…
const DISPLAY = /\$\$([\s\S]+?)\$\$/;

// `strong`: a section's In short. A formula on its own line is fitted to the width
// as on a formula card (one result a line, then smaller, then wrapped): at this
// size 41 of the lessons' 94 ran off a phone and had to be scrolled sideways.
export function Markdown({ text, strong = false }) {
  const parts = String(text ?? '').split(DISPLAY);
  return (
    <div className={`text-fluid-base ${strong ? 'font-semibold' : ''} text-textMain leading-relaxed min-w-0 math-scroll-mobile !pb-0 [&_p]:m-0 [&_p+p]:mt-3 [&_table]:w-full`}>
      {parts.map((part, i) => (i % 2
        ? <FitLines key={i} className="my-2 text-center" lines={formulaLines(`$${part.trim().replace(/\s*\n\s*/g, ' ')}$`)} />
        : part.trim() && <LatexRenderer key={i} content={readingText(part)} />))}
    </div>
  );
}

// The discussion: paragraphs (Markdown, tables included) with figures among them.
function Body({ items, section }) {
  const isFigure = (item) => typeof item !== 'string';
  return items.map((item, i) => (isFigure(item)
    ? <Figure key={i} spec={item} number={`${section}.${items.slice(0, i + 1).filter(isFigure).length}`} />
    : <Markdown key={i} text={item} />));
}

function IconList({ items, icon: Icon, iconColor }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((t, i) => (
        <li key={i} className="flex items-start gap-2.5 text-fluid-base text-textMain leading-relaxed min-w-0">
          <Icon size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 mt-[0.3125rem]" style={{ color: iconColor }} />
          <div className="min-w-0 flex-1 math-scroll-mobile !pb-0 [&_p]:!m-0"><LatexRenderer content={readingText(t)} /></div>
        </li>
      ))}
    </ul>
  );
}

function KeyFormulas({ cards }) {
  if (cards.length > OPEN_FORMULAS) {
    return (
      <Disclosure title={`Key formulas · ${cards.length}`} description="Tap a formula for its symbols and board tip.">
        <FormulaList cards={cards} />
      </Disclosure>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-h3 text-textMain">Key formulas</p>
      <Card variant="inset" padding="sm" className="!py-0">
        <FormulaList cards={cards} />
      </Card>
    </div>
  );
}

const LEVELS = { basic: 'Basic', board: 'Board level' };

// A worked example a step at a time: try it, then check each step against yours.
function Example({ example, number }) {
  const steps = example.steps || [];
  const [shown, setShown] = useState(0);
  const all = shown >= steps.length;
  return (
    <Card variant="inset" padding="md" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-label">Worked example {number}</p>
        {example.level && <Badge tone={example.level === 'board' ? 'signal' : 'neutral'}>{LEVELS[example.level] || example.level}</Badge>}
      </div>
      {example.title && <p className="text-h3 text-textMain">{example.title}</p>}
      <Markdown text={example.problem} />
      {shown > 0 && (
        <ol aria-label={`Worked example ${number} solution`} className="flex flex-col gap-3 border-t border-border pt-4">
          {steps.slice(0, shown).map((step, i) => (
            <li key={i} className="flex items-start gap-2.5 min-w-0">
              <span aria-hidden="true" className="shrink-0 grid place-items-center w-6 h-6 mt-0.5 rounded-full border border-border2 text-xs tabular-nums text-muted2">{i + 1}</span>
              <div className="min-w-0 flex-1"><Markdown text={step} /></div>
            </li>
          ))}
        </ol>
      )}
      {all && example.answer && (
        <div className="rounded-[var(--radius-default)] border px-3 py-2.5" style={tint('var(--accent-success)', 10)}>
          <p className="text-label">Answer</p>
          <Markdown text={example.answer} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {all ? (
          <Button size="sm" variant="ghost" onClick={() => setShown(0)}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Try it again
          </Button>
        ) : (
          <>
            <Button size="sm" variant="secondary" onClick={() => setShown((s) => s + 1)}>Show step {shown + 1} of {steps.length}</Button>
            <Button size="sm" variant="ghost" onClick={() => setShown(steps.length)}>Show all</Button>
          </>
        )}
      </div>
    </Card>
  );
}

// The one-example format the first lessons were written in.
function LegacyExample({ example }) {
  return (
    <Disclosure title="Worked example" description="Try it first, then open the solution.">
      <div className="flex flex-col gap-3">
        <Markdown text={example.problem} />
        <div className="border-t border-border pt-3">
          <p className="text-label mb-1">Solution</p>
          <Markdown text={example.solution} />
        </div>
      </div>
    </Disclosure>
  );
}

/**
 * One "Check yourself" question. Once its answer shows, the learner says how
 * it went: a missed one waits on the topic's last page until it's got.
 */
export function CheckItem({ item, number, missed, onMark }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex flex-col gap-2 py-3 min-w-0">
      <div className="flex items-start gap-2.5 min-w-0">
        <span aria-hidden="true" className="shrink-0 text-fluid-base leading-relaxed font-semibold tabular-nums text-muted2">{number}.</span>
        <Markdown text={item.q} />
      </div>
      {open ? (
        <>
          <div className="rounded-[var(--radius-default)] border px-3 py-2.5" style={tint('var(--accent-success)', 10)}>
            <Markdown text={item.a} />
          </div>
          <div role="group" aria-label={`Question ${number}: how did it go?`} className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => { onMark(false); setOpen(false); }}>
              <Check size={14} strokeWidth={2} aria-hidden="true" /> Got it
            </Button>
            <Button size="sm" variant="secondary" aria-pressed={missed} onClick={() => onMark(true)}>
              <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" /> Missed it
            </Button>
            {missed && <span role="status" className="text-xs text-muted2">Kept for the end of the topic.</span>}
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="secondary" aria-label={`Show answer to question ${number}`} onClick={() => setOpen(true)}>Show answer</Button>
          {missed && <span className="text-xs text-muted2">Missed last time</span>}
        </div>
      )}
    </li>
  );
}

function CheckYourself({ items, missed, onMark }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-h3 text-textMain flex items-center gap-2">
        <Lightbulb size={16} strokeWidth={2} aria-hidden="true" /> Check yourself
      </p>
      <ol className="divide-y divide-border">
        {items.map((item, i) => <CheckItem key={i} item={item} number={i + 1} missed={missed.includes(i)} onMark={(m) => onMark(i, m)} />)}
      </ol>
    </div>
  );
}

/**
 * `page`: the subtopic is a page of its own (no rule above it, and its last
 * action is the page's Next). `quickCheck`: drawn after the reading.
 */
export default function SubtopicSection({ index, row, section, cards, questions, missed, onMark, onPractise, onToggleRead, contentsLink, quickCheck = null, page = false }) {
  const examples = section?.examples || [];
  return (
    <section id={anchorOf(row)} aria-labelledby={`${anchorOf(row)}-h`} className={`flex flex-col gap-5 scroll-mt-28 min-w-0 ${page ? '' : 'border-t border-border pt-6'}`}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="shrink-0 grid place-items-center w-8 h-8 rounded-full text-sm font-bold tabular-nums border"
          style={row.done
            ? { background: 'color-mix(in srgb, var(--accent-success) 18%, transparent)', borderColor: 'var(--accent-success)', color: 'var(--text-main)' }
            : { borderColor: 'var(--border-light)', color: 'var(--text-muted)' }}
        >
          {row.done ? <Check size={15} strokeWidth={2.5} /> : index}
        </span>
        <h3 id={`${anchorOf(row)}-h`} className={`${page ? 'text-h1' : 'text-h2 pt-0.5'} text-textMain [overflow-wrap:anywhere]`}>
          <span className="sr-only">{index}. </span>{row.name}{row.done && <span className="sr-only"> (read)</span>}
        </h3>
      </div>

      {section ? (
        <>
          {section.inShort && <Markdown text={section.inShort} strong />}
          {section.figures?.length > 0 && <Figures list={section.figures} />}
          {section.body?.length > 0 && <Body items={section.body} section={index} />}
          {section.keyIdeas?.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-h3 text-textMain">{section.body?.length > 0 ? 'Remember' : 'Key ideas'}</p>
              <IconList items={section.keyIdeas} icon={CheckCircle2} iconColor="var(--accent-success)" />
            </div>
          )}
          {cards.length > 0 && <KeyFormulas cards={cards} />}
          {examples.map((ex, i) => <Example key={i} example={ex} number={i + 1} />)}
          {examples.length === 0 && section.example && <LegacyExample example={section.example} />}
          {section.traps?.length > 0 && (
            <div className="flex flex-col gap-2 rounded-[var(--radius-default)] border p-4" style={tint('var(--color-reeAmber)')}>
              <p className="text-h3 text-textMain">Board traps</p>
              <IconList items={section.traps} icon={TriangleAlert} iconColor="var(--color-reeAmber-text)" />
            </div>
          )}
          {section.check?.length > 0 && <CheckYourself items={section.check} missed={missed} onMark={onMark} />}
        </>
      ) : (
        <>
          <p className="text-sm text-muted2">{row.own ? 'Your own subtopic.' : 'The lesson for this subtopic is coming.'}</p>
          {cards.length > 0 && <KeyFormulas cards={cards} />}
        </>
      )}

      {quickCheck}

      <div className="flex flex-wrap items-center gap-2">
        {questions > 0 && (
          <Button size="sm" variant={page ? 'secondary' : 'primary'} onClick={() => onPractise(row)}>Practise this subtopic <span className="tabular-nums opacity-80">· {questions}</span></Button>
        )}
        {/* On its own page, Done does the ticking; this is there to undo it. */}
        {(!page || row.done) && (
          <Button size="sm" variant="secondary" aria-pressed={row.done} onClick={() => onToggleRead(row)}>
            {row.done ? <><Check size={14} strokeWidth={2} aria-hidden="true" /> Read</> : 'Mark as read'}
          </Button>
        )}
        {contentsLink && (
          <Button as="a" href={`#${CONTENTS}`} size="sm" variant="ghost" className="ml-auto text-muted2">
            <ChevronUp size={14} strokeWidth={1.75} aria-hidden="true" /> Contents
          </Button>
        )}
      </div>
    </section>
  );
}
