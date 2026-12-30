// src/features/lessons/TopicLesson.jsx
//
// Library › Lessons › a topic: its lesson, a page per syllabus subtopic in the
// learner's order (2026-12-22). A start page says what the topic is about and
// lists the subtopics; each subtopic's page ends with a quick check and "Done,
// next"; the last page gathers what's left. The page is in the URL (?at=), and
// the device remembers it per topic (lessonPlaces). Electric Circuits 1 was one
// page about 56 phone screens long; that layout is still there, as "Read it
// all on one page" (?view=whole). ?view=review is the topic's review sheet
// (LessonReview): only what to remember, the formulas and the traps.
//
// The read tick is the same one as Progress › Topics › Syllabus. Ticking the
// last subtopic also ticks the topic's Read.
//
// On a wide screen Contents is a rail beside the lesson; on a phone a slim bar
// ("3 / 12 · Nodal Analysis") floats under the header once the page's own top
// has scrolled away, and opens Contents as a sheet. Everything sits in one
// reading column, so its edges line up.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Card, Modal, ProgressIndicator, Skeleton } from '../../components/ui';
import { ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, Crosshair, ListChecks } from '../../components/ui/icons';
import useMediaQuery from '../../hooks/useMediaQuery';
import { useReferenceCards } from '../reference/useReferenceCards';
import { topicCardsLink } from '../reference/topicCards';
import { useTopicDrills } from '../syllabus/subtopicChoices';
import { useSyllabus } from '../syllabus/useSyllabus';
import { drillPreset, launchPractice, subtopicDrillPreset } from '../active-recall/presets';
import { anchorOf, CONTENTS, loadLesson, sectionFor } from './lessonContent';
import { END, leftAt, markCheck, missedIn, tidy, useLessonPlaces } from './lessonPlaces';
import LessonReview from './LessonReview';
import LessonSection, { CheckItem, Markdown } from './LessonSection';
import QuickCheck, { QUICK_CHECK } from './QuickCheck';

// The reading column: every block in it shares these edges.
const COLUMN = 'w-full max-w-[44rem] mx-auto';
// The rail needs room beside the lesson: the sidebar takes ~20rem at this width.
const RAIL = '(min-width: 1280px)';
const SYLLABUS_FRESH_MS = 30 * 60 * 1000;

// The subtopics as links, the one you're reading marked (aria-current).
// `toPage` gives a subtopic's page; without it they are anchors on this one.
function ContentsList({ rows, current, onPick, toPage, className = 'flex flex-col' }) {
  return (
    <ol className={className}>
      {rows.map((row, i) => {
        const here = current === row.id;
        const props = {
          onClick: onPick,
          'aria-current': here ? 'location' : undefined,
          className: `flex items-baseline gap-2 py-1.5 px-2 -mx-2 rounded-[var(--radius-sm)] pointer-coarse:min-h-11 pointer-coarse:items-center text-sm hover:text-[var(--accent-text)] ${here ? 'bg-surface2 text-[var(--accent-text)] font-semibold' : 'text-textMain'}`,
        };
        const label = (
          <>
            <span className="text-muted2 tabular-nums min-w-6 shrink-0 whitespace-nowrap">{i + 1}.</span>
            <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">{row.name}</span>
            {row.done && <><Check size={13} strokeWidth={2.5} aria-hidden="true" className="shrink-0" style={{ color: 'var(--accent-success)' }} /><span className="sr-only">read</span></>}
          </>
        );
        return (
          <li key={row.id} className="min-w-0">
            {toPage ? <Link {...toPage(row.id)} {...props}>{label}</Link> : <a href={`#${anchorOf(row)}`} {...props}>{label}</a>}
          </li>
        );
      })}
    </ol>
  );
}

function ContentsHead({ read, total }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-eyebrow">Contents · {total} subtopics</p>
      <ProgressIndicator size="sm" tone="success" value={read} max={total} label={read ? `${read} of ${total} read` : 'Each one ticks as you finish it'} />
    </div>
  );
}

// The section in the reading band near the top of the screen, as you scroll
// (the whole lesson on one page).
function useCurrentSection(key) {
  const [current, setCurrent] = useState(null);
  useEffect(() => {
    const ids = key ? key.split('|') : [];
    if (ids.length === 0 || typeof IntersectionObserver === 'undefined') return undefined;
    const showing = new Map();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) showing.set(e.target.id, e.isIntersecting);
      const first = ids.find((id) => showing.get(id));
      if (first) setCurrent(first);
    }, { rootMargin: '-15% 0px -60% 0px' });
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [key]);
  return current;
}

// Whether an element has scrolled up out of view (not merely below it). `key`:
// another page's element is another one to watch.
function useScrolledPast(ref, active, key) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [ref, active, key]);
  return active && past;
}

function TopicStep({ to, direction }) {
  const Icon = direction === 'previous' ? ChevronLeft : ArrowRight;
  return (
    <Card as="button" type="button" variant="interactive" padding="sm" onClick={to.go}
      className={`flex flex-col gap-1 cursor-pointer min-w-0 w-full h-full ${direction === 'next' ? 'text-right items-end' : 'text-left items-start'}`}>
      <span className="text-eyebrow flex items-center gap-1">
        {direction === 'previous' && <Icon size={12} strokeWidth={2} aria-hidden="true" />}
        {direction === 'previous' ? 'Previous topic' : 'Next topic'}
        {direction === 'next' && <Icon size={12} strokeWidth={2} aria-hidden="true" />}
      </span>
      <span className="text-sm font-semibold text-textMain [overflow-wrap:anywhere]">{to.topic}</span>
      {!to.ready && <span className="text-xs text-muted2">Lesson coming</span>}
    </Card>
  );
}

// The topic's last page: what isn't ticked, the checks missed, and what next.
function EndPage({ topic, rows, read, checks, toPage, onMark, onPractise }) {
  const unread = rows.filter((r) => !r.done);
  return (
    <section aria-labelledby="lesson-end" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 id="lesson-end" className="text-h1 text-textMain">{unread.length === 0 ? `That’s all of ${topic}` : `The end of ${topic}`}</h3>
        <ProgressIndicator size="sm" tone="success" value={read} max={rows.length} label={`${read} of ${rows.length} read`} />
      </div>
      {unread.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-h3 text-textMain">Not ticked yet</p>
          <ul className="flex flex-col">
            {unread.map((r) => (
              <li key={r.id}><Link {...toPage(r.id)} className="inline-flex items-center py-1.5 pointer-coarse:min-h-11 text-sm text-[var(--accent-text)] hover:underline underline-offset-2">{r.name}</Link></li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <p className="text-h3 text-textMain">Look at these again</p>
        {checks.length === 0 ? (
          <p className="text-sm text-muted2">Nothing here. Questions you mark Missed it in Check yourself wait here until you get them.</p>
        ) : (
          <ol className="divide-y divide-border">
            {checks.map((c, i) => <CheckItem key={`${c.section}|${c.index}`} item={c.item} number={i + 1} missed onMark={(m) => onMark(c.section, c.index, m)} />)}
          </ol>
        )}
      </div>
      <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={onPractise}>
        <Crosshair size={16} strokeWidth={2} aria-hidden="true" /> Practise {topic}
      </Button>
    </section>
  );
}

/**
 * @param {{ subject: string, topic: string, topicId: string|null, rows: Array, ready: boolean, actions: object,
 *   previous?: { topic, ready, go }|null, next?: { topic, ready, go }|null }} props
 * rows: the topic's subtopics as this learner sees them (useSubtopics).
 */
export default function TopicLesson({ subject, topic, topicId, rows, ready, actions, previous = null, next = null, trail = null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [lesson, setLesson] = useState({ key: null, value: undefined });
  const key = `${subject}|${topic}`;
  useEffect(() => {
    let live = true;
    loadLesson(subject, topic)
      .then((value) => { if (live) setLesson({ key, value }); })
      .catch(() => { if (live) setLesson({ key, value: null }); });
    return () => { live = false; };
  }, [subject, topic, key]);
  const content = lesson.key === key ? lesson.value : undefined;
  const sectionOf = (row) => (content ? sectionFor(content, row.suggestedName || row.name) : null);

  const { cards } = useReferenceCards();
  const cardsBySubtopic = useMemo(() => {
    const out = new Map();
    for (const c of cards) {
      if (c.subject !== subject || c.topic?.name !== topic || !c.subtopic?.id) continue;
      if (!out.has(c.subtopic.id)) out.set(c.subtopic.id, []);
      out.get(c.subtopic.id).push(c);
    }
    return out;
  }, [cards, subject, topic]);
  const drills = useTopicDrills(topicId);
  const syllabus = useSyllabus({ fetchIfOlderThanMs: SYLLABUS_FRESH_MS });
  const shown = rows.filter((r) => !r.off);
  const readCount = shown.filter((r) => r.done).length;

  // Which page: the start, one subtopic's, the end, the review sheet, or all on one.
  const at = params.get('at');
  const whole = params.get('view') === 'whole';
  const review = params.get('view') === 'review';
  const index = whole || review ? -1 : shown.findIndex((r) => r.id === at);
  const row = shown[index];
  const page = whole ? 'whole' : review ? 'review' : row ? 'step' : at === END ? 'end' : 'start';

  const searchFor = (patch) => {
    const p = new URLSearchParams(params);
    for (const k of ['at', 'view']) { if (patch[k]) p.set(k, patch[k]); else p.delete(k); }
    return p;
  };
  // Page to page replaces, so Back goes to the start page and then the topics,
  // not back through every subtopic.
  const replace = page !== 'start';
  // `fromStart`: the start page is the entry behind this one, so going to it is
  // going back, not a second copy of it.
  const state = page === 'start' ? { fromStart: true } : location.state;
  const toPage = (id) => ({ to: { search: `?${searchFor({ at: id })}` }, replace, state });
  const open = (patch) => setParams(searchFor(patch), { replace, state });
  const openStart = () => (location.state?.fromStart ? navigate(-1) : open({}));

  // Where you are, for Carry on here and on Today.
  const { places, update } = useLessonPlaces();
  const where = useMemo(() => ({ subject, topic }), [subject, topic]);
  const hereId = page === 'step' ? row.id : null;
  const hereName = page === 'step' ? row.name : null;
  useEffect(() => {
    if (hereId) update((p) => leftAt(p, where, { id: hereId, name: hereName }));
    else if (page === 'end') update((p) => leftAt(p, where, null));
  }, [page, hereId, hereName, where, update]);

  // A subtopic switched off since, or a check an edit took away, can't be
  // carried on with.
  const ids = shown.map((r) => r.id).join('|');
  useEffect(() => {
    if (!content || !ids) return;
    update((p) => tidy(p, where, ids.split('|'), (section, i) => !!sectionFor(content, section)?.check?.[i]));
  }, [content, ids, where, update]);

  // A new page starts at its top, with focus there, as a route change does.
  const topRef = useRef(null);
  const seen = useRef(`${page}|${at}`);
  useEffect(() => {
    const now = `${page}|${at}`;
    if (seen.current === now) return;
    seen.current = now;
    topRef.current?.scrollIntoView?.({ block: 'start' });
    topRef.current?.focus({ preventScroll: true });
  }, [page, at]);

  const wide = useMediaQuery(RAIL);
  const scrolledTo = useCurrentSection(page === 'whole' ? shown.map(anchorOf).join('|') : '');
  const current = page === 'whole' ? shown.find((r) => anchorOf(r) === scrolledTo)?.id : hereId;
  const barRow = shown.findIndex((r) => r.id === current);
  const barRef = useRef(null);
  const showBar = useScrolledPast(barRef, !wide && (page === 'whole' || page === 'step') && shown.length > 0, `${page}|${at}`);
  const [picking, setPicking] = useState(false);

  const practise = (r) => launchPractice(navigate, subtopicDrillPreset({ subject, topic, subtopicId: r.subtopicId, subtopicName: r.name }));
  const toggleRead = (r) => {
    const nowDone = !r.done;
    actions.setDone(r, topicId, nowDone).catch(() => toast.error('Couldn’t save that. It will try again when you’re back online.'));
    // Read: what to carry on with is the next one that isn't.
    if (nowDone) {
      const i = shown.indexOf(r);
      const unread = [...shown.slice(i + 1), ...shown.slice(0, i)].find((x) => !x.done);
      update((p) => leftAt(p, where, unread ? { id: unread.id, name: unread.name } : null));
    }
    // The last one read: the topic is read, as Progress › Syllabus ticks it.
    const topicRow = syllabus.topics?.find((t) => t.topicId === topicId);
    if (nowDone && readCount + 1 === shown.length && topicRow && !topicRow.read) {
      syllabus.saveTopic(topicId, { read: true })
        .then(() => toast.success(`${topic} is marked read in your syllabus.`))
        .catch(() => {});
    }
  };

  const mark = (section, i, missed) => update((p) => markCheck(p, where, section, i, missed));
  const missed = missedIn(places, where);
  // Those whose question is still in the lesson.
  const checks = missed.flatMap((m) => {
    const item = content && sectionFor(content, m.section)?.check?.[m.index];
    return item ? [{ ...m, item }] : [];
  });

  const cardsOf = (r) => (r.subtopicId && cardsBySubtopic.get(r.subtopicId)) || [];
  const practiseTopic = () => launchPractice(navigate, drillPreset({ topicId, topic, subject }));
  const sectionProps = (r, i) => {
    const section = sectionOf(r);
    const name = section?.name ?? r.name;
    return {
      index: i + 1,
      row: r,
      section,
      cards: cardsOf(r),
      questions: (r.subtopicId && drills.counts.get(r.subtopicId)) || 0,
      missed: missed.filter((m) => m.section === name).map((m) => m.index),
      onMark: (checkIndex, wasMissed) => mark(name, checkIndex, wasMissed),
      onPractise: practise,
      onToggleRead: toggleRead,
    };
  };

  const contentsCard = (
    <Card id={CONTENTS} ref={page === 'whole' ? barRef : undefined} padding="md" className="flex flex-col gap-3 scroll-mt-20">
      <nav aria-label="Contents" className="flex flex-col gap-3">
        <ContentsHead read={readCount} total={shown.length} />
        <ContentsList rows={shown} current={current} toPage={page === 'whole' ? undefined : toPage} className="grid grid-cols-1 sm:grid-cols-2 gap-x-6" />
      </nav>
    </Card>
  );

  // Takes no room: the bar hangs from a zero-height sticky line, so showing it
  // never shifts the lesson.
  const floatingBar = !wide && (
    <div className="sticky top-[var(--sticky-top,0.75rem)] z-30 h-0">
      <div inert={!showBar} className={`transition-opacity duration-200 ${showBar ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <div className="bg-surface/90 backdrop-blur-xl reduce-transparency:bg-surface reduce-transparency:backdrop-blur-none border border-border2/60 rounded-[var(--radius-lg)] shadow-sm px-1">
          <Button variant="ghost" size="sm" fullWidth className="!justify-start gap-2 min-w-0" onClick={() => setPicking(true)} aria-label={`Contents: ${barRow >= 0 ? `${barRow + 1} of ${shown.length}, ${shown[barRow].name}` : `${shown.length} subtopics`}`}>
            <ListChecks size={15} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
            <span className="tabular-nums text-muted2 shrink-0">{barRow >= 0 ? `${barRow + 1} / ${shown.length}` : 'Contents'}</span>
            {barRow >= 0 && <span className="truncate font-semibold text-textMain min-w-0">{shown[barRow].name}</span>}
            <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" className="ml-auto shrink-0" />
          </Button>
        </div>
      </div>
    </div>
  );

  const overview = content === undefined ? <Skeleton className="h-12" /> : content?.overview ? (
    <Markdown text={content.overview} />
  ) : (
    <p className="text-sm text-muted2">The lesson for this topic is coming. Its subtopics, formula cards and drills are below.</p>
  );
  const cardsTo = topicCardsLink(subject, topic);
  const left = shown.find((r) => r.id === places.topics[key]?.at);
  const goOn = left || shown.find((r) => !r.done) || shown[0];

  let body;
  if (!ready && shown.length === 0) body = <Skeleton className="h-40" />;
  else if (shown.length === 0) body = <p className="text-sm text-muted2">This topic has no subtopics listed yet.</p>;
  else if (page === 'whole') {
    body = (
      <>
        {!wide && <>{contentsCard}{floatingBar}</>}
        {shown.map((r, i) => <LessonSection key={r.id} {...sectionProps(r, i)} contentsLink={!wide} />)}
      </>
    );
  } else if (page === 'step') {
    const after = shown[index + 1];
    const before = shown[index - 1];
    const onward = after ? `next: ${after.name}` : 'finish the topic';
    const go = () => open({ at: after?.id || END });
    const checkable = !!row.subtopicId && (drills.tagged?.get(row.subtopicId) || 0) >= QUICK_CHECK;
    body = (
      <>
        {floatingBar}
        <LessonSection
          key={row.id}
          {...sectionProps(row, index)}
          page
          quickCheck={checkable && (
            <QuickCheck key={row.id} subject={subject} topic={topic} row={row} pool={drills.tagged.get(row.subtopicId)} onPass={() => { if (!row.done) toggleRead(row); }} />
          )}
        />
        <nav aria-label="Lesson pages" className="flex flex-col sm:flex-row-reverse sm:justify-between gap-2 border-t border-border pt-5">
          <div className="flex flex-col sm:flex-row-reverse gap-2 min-w-0">
            {/* One main button a page: the quick check, until the subtopic is read. */}
            <Button size="lg" variant={checkable && !row.done ? 'secondary' : 'primary'} className="min-w-0 h-auto min-h-12 py-2.5 whitespace-normal text-left" onClick={() => { if (!row.done) toggleRead(row); go(); }}>
              {row.done ? `${onward.charAt(0).toUpperCase()}${onward.slice(1)}` : `Done, ${onward}`} <ArrowRight size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
            </Button>
            {!row.done && <Button size="lg" variant="ghost" onClick={go}>Skip for now</Button>}
          </div>
          <Button size="lg" variant="ghost" className="!justify-start" onClick={() => (before ? open({ at: before.id }) : openStart())}>
            <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /> {before ? 'Back' : 'Topic start'}
          </Button>
        </nav>
      </>
    );
  } else if (page === 'end') {
    body = <EndPage topic={topic} rows={shown} read={readCount} checks={checks} toPage={toPage} onMark={mark} onPractise={practiseTopic} />;
  } else if (page === 'review') {
    body = content === undefined ? <Skeleton className="h-40" /> : <LessonReview topic={topic} rows={shown} sectionOf={sectionOf} cardsOf={cardsOf} toPage={toPage} onPractise={practiseTopic} />;
  } else body = contentsCard;

  // Under the title, above the overview: a phone showed fifteen lines before it.
  const begin = page === 'start' && shown.length > 0 && (
    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
      <Button size="lg" className="min-w-0 h-auto min-h-12 py-2.5 whitespace-normal text-left" onClick={() => open({ at: goOn.id })}>
        {left ? `Carry on: ${goOn.name}` : readCount === 0 ? `Start: ${goOn.name}` : readCount < shown.length ? `Next: ${goOn.name}` : 'Read it again'} <ArrowRight size={16} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      </Button>
      {checks.length > 0 && (
        <Button size="lg" variant="secondary" onClick={() => open({ at: END })}>{checks.length} to look at again</Button>
      )}
    </div>
  );

  const stepping = page === 'step' || page === 'end';
  const article = (
    <article aria-labelledby="lesson-title" className="reading flex flex-col gap-6 min-w-0">
      {trail}
      <header ref={page === 'step' ? barRef : undefined} className="flex flex-col gap-3">
        <div ref={topRef} tabIndex={-1} className="flex flex-col gap-1 outline-hidden scroll-mt-[calc(var(--sticky-top,0.75rem)+0.75rem)]">
          {!stepping && <p className="text-eyebrow">{subject}</p>}
          <h2 id="lesson-title" className={stepping ? 'text-sm font-medium text-muted2 [overflow-wrap:anywhere]' : 'text-h1 text-textMain [overflow-wrap:anywhere]'}>{topic}</h2>
          {/* Focus lands here on a new page: say which one it is. */}
          {page === 'step' && <span className="sr-only">, {index + 1} of {shown.length}: {row.name}</span>}
          {page === 'end' && <span className="sr-only">, the last page</span>}
        </div>
        {page === 'step' && (
          <div className="flex items-end gap-3">
            <ProgressIndicator size="sm" value={index + 1} max={shown.length} label={`${index + 1} of ${shown.length}`} className="flex-1" />
            {!wide && <Button size="sm" variant="secondary" onClick={() => setPicking(true)}><ListChecks size={14} strokeWidth={1.75} aria-hidden="true" /> Contents</Button>}
          </div>
        )}
        {!stepping && (
          <>
            {begin}
            {page === 'review' && <p className="text-fluid-base text-muted2">The review sheet: what to remember from every subtopic, its formulas and its traps. Tap a name to read it in full.</p>}
            <div className="flex flex-wrap items-center gap-2">
              {page === 'start' && content && shown.length > 0 && (
                <Button size="sm" variant="secondary" onClick={() => open({ view: 'review' })}>
                  <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" /> Review sheet
                </Button>
              )}
              <Button as={Link} to={cardsTo.to} state={cardsTo.state} size="sm" variant="secondary">
                <BookOpen size={14} strokeWidth={1.75} aria-hidden="true" /> Formula cards
              </Button>
              {shown.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => (page === 'start' ? open({ view: 'whole' }) : openStart())}>{page === 'start' ? 'Read it all on one page' : 'One subtopic at a time'}</Button>
              )}
            </div>
            {page !== 'review' && overview}
          </>
        )}
      </header>

      {body}

      {page !== 'step' && content?.sources?.length > 0 && (
        <footer className="flex flex-col gap-2 border-t border-border pt-4">
          <p className="text-label">Sources</p>
          <ul className="flex flex-col gap-1 text-sm text-muted2">{content.sources.map((s) => <li key={s}>{s}</li>)}</ul>
        </footer>
      )}

      {page !== 'step' && (previous || next) && (
        <nav aria-label="More topics" className="grid grid-cols-2 gap-3">
          <div className="min-w-0">{previous && <TopicStep to={previous} direction="previous" />}</div>
          <div className="min-w-0">{next && <TopicStep to={next} direction="next" />}</div>
        </nav>
      )}

      <Modal open={picking} onClose={() => setPicking(false)} title="Contents" size="sm">
        <div className="flex flex-col gap-3">
          <ContentsHead read={readCount} total={shown.length} />
          <ContentsList rows={shown} current={current} toPage={page === 'whole' ? undefined : toPage} onPick={() => setPicking(false)} />
        </div>
      </Modal>
    </article>
  );

  // The start page lists the contents itself.
  if (!wide || shown.length === 0 || page === 'start') return <div className={COLUMN}>{article}</div>;
  return (
    <div className="grid grid-cols-[minmax(0,44rem)_15rem] justify-center gap-10 items-start">
      {article}
      <div className="sticky top-[calc(var(--sticky-top,0.75rem)+0.5rem)] max-h-[calc(100dvh-var(--sticky-top,0.75rem)-2rem)] overflow-y-auto overscroll-contain px-2 -ml-2">
        <nav aria-label="Contents" className="flex flex-col gap-3">
          <ContentsHead read={readCount} total={shown.length} />
          <ContentsList rows={shown} current={current} toPage={page === 'whole' ? undefined : toPage} />
        </nav>
      </div>
    </div>
  );
}
