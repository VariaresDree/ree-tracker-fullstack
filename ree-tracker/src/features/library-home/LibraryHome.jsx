// src/features/library-home/LibraryHome.jsx
//
// The Library's front page (2026-12-24): one search, what you were in the middle of,
// all eight sections with one fact each, and what's new. It opened on Handouts, with
// four of the eight out of sight on a phone.
import { Suspense, useDeferredValue, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSyncedUserData } from '../../hooks/useSyncedUserData';
import { lazy } from '../../utils/lazyWithRetry';
import ErrorBoundary from '../../components/ErrorBoundary';
import NavRow from '../../components/NavRow';
import SearchField from '../conversion/SearchField';
import { Card, CardTitle, Grid, IconChip, Skeleton } from '../../components/ui';
import { Cloud, ExternalLink, GraduationCap } from '../../components/ui/icons';
import { carryOn, useLessonPlaces } from '../lessons/lessonPlaces';
import { lastSeen, newSince } from '../materials/handoutsSeen';
import { lastHandout } from '../materials/recentHandouts';
import { useMyFiles } from '../my-files/filesStore';
import { listQuizzes } from '../quiz-launcher/quizStore';
import { factsOf, GROUPS, tileId } from './sections';

const LibraryResults = lazy(() => import('./LibraryResults'));
const noOverlay = (value) => ({ value, count: 0 });
const added = (iso) => `Added ${new Date(iso).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric' })}`;

function useQuizCount(uid) {
  const [count, setCount] = useState(null);
  useEffect(() => {
    let live = true;
    listQuizzes(uid).then((all) => { if (live) setCount(all.length); }).catch(() => {});
    return () => { live = false; };
  }, [uid]);
  return count;
}

function Tile({ section, tone, fact }) {
  return (
    <Card as={Link} id={tileId(section.id)} to={`/library?tab=${section.id}`} state={{ fromFront: true }} variant="interactive" padding="sm" className="h-full flex flex-col gap-2 min-w-0">
      <IconChip icon={section.icon} tone={tone} size="sm" />
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-textMain">{section.label}</span>{' '}
        <span className="block text-xs text-muted2 [overflow-wrap:anywhere]">{fact}</span>
      </span>
    </Card>
  );
}

function Group({ group, facts }) {
  return (
    <section aria-labelledby={`library-${group.id}`} className="flex flex-col gap-2 min-w-0">
      <h2 id={`library-${group.id}`} className="text-sm font-semibold text-muted2">{group.label}</h2>
      <Grid as="ul" kind="kpi" gap="sm">
        {group.sections.map((s) => <li key={s.id}><Tile section={s} tone={group.tone} fact={facts[s.id]} /></li>)}
      </Grid>
    </section>
  );
}

export default function LibraryHome() {
  const uid = useAuth().currentUser?.uid;
  // The search is in the address too, so Back from something found returns to it. The box
  // keeps its own text: the address follows a moment later, and driving the box from it
  // dropped letters typed quickly. What the address brings (Back) replaces the text.
  const [params, setParams] = useSearchParams();
  const inAddress = params.get('q') || '';
  const [query, setQuery] = useState(inAddress);
  const [address, setAddress] = useState({ seen: inAddress, sent: inAddress });
  if (inAddress !== address.seen) {
    setAddress({ ...address, seen: inAddress });
    if (inAddress !== address.sent) setQuery(inAddress);
  }
  useEffect(() => {
    if (query === address.sent) return undefined;
    const t = setTimeout(() => {
      setAddress((a) => ({ ...a, sent: query }));
      setParams(query ? { q: query } : {}, { replace: true });
    }, 250);
    return () => clearTimeout(t);
  }, [query, address.sent, setParams]);
  const slowQuery = useDeferredValue(query);

  const { value: summary } = useSyncedUserData({ endpoint: '/api/user/library', cacheName: 'librarySummary', overlay: noOverlay });
  const known = summary?.handouts ? summary : null;
  const fresh = newSince(known?.handouts.newest || [], lastSeen(uid));
  const { files, loaded } = useMyFiles(uid);
  const quizzes = useQuizCount(uid);
  const facts = factsOf({ summary: known, fresh: fresh.length, files: loaded ? files.length : null, quizzes });
  const lesson = carryOn(useLessonPlaces().places);
  const handout = lastHandout(uid);

  return (
    <div className="flex flex-col gap-6">
      <SearchField label="Search the Library" placeholder="A formula, a topic, a handout, a unit…" value={query} onChange={setQuery} />
      {query.trim() ? (
        <ErrorBoundary name="Search"><Suspense fallback={<Skeleton className="h-64" />}><LibraryResults query={slowQuery.trim() ? slowQuery : query} /></Suspense></ErrorBoundary>
      ) : (
        <>
          {(lesson || handout) && (
            <Card as="section" padding="sm" aria-labelledby="library-carry-on" className="flex flex-col gap-1">
              <CardTitle id="library-carry-on" className="px-3 pt-1">Carry on</CardTitle>
              <Grid as="ul" kind="pair" gap="none">
                {lesson && <li><NavRow icon={GraduationCap} label={lesson.name} detail={`Lesson, ${lesson.missed > 0 ? `${lesson.missed} to look at again` : lesson.topic}`} to={`/library?${new URLSearchParams({ tab: 'lessons', subject: lesson.subject, topic: lesson.topic, at: lesson.id })}`} /></li>}
                {handout && <li><NavRow icon={Cloud} label={handout.name} detail="The handout you opened last" to={`/library?${new URLSearchParams({ tab: 'handouts', material: handout.id })}`} /></li>}
              </Grid>
            </Card>
          )}
          {/* Read and Look up have two each, so they share a row where there's room. */}
          <Grid kind="pair" gap="lg">
            {GROUPS.slice(0, 2).map((g) => <Group key={g.id} group={g} facts={facts} />)}
          </Grid>
          {GROUPS.slice(2).map((g) => <Group key={g.id} group={g} facts={facts} />)}
          {fresh.length > 0 && (
            <Card as="section" padding="sm" aria-labelledby="library-new" className="flex flex-col gap-1">
              <CardTitle id="library-new" className="px-3 pt-1">New handouts</CardTitle>
              <ul className="flex flex-col">
                {fresh.slice(0, 3).map((m) => (
                  <li key={m.id}>
                    <NavRow icon={m.url ? ExternalLink : Cloud} label={m.name} detail={added(m.createdAt)} to={m.url || `/library?${new URLSearchParams({ tab: 'handouts', material: m.id })}`} {...(m.url ? { target: '_blank', rel: 'noopener noreferrer' } : {})} />
                  </li>
                ))}
              </ul>
              {fresh.length > 3 && <Link to="/library?tab=handouts" className="px-3 pb-1 inline-flex items-center pointer-coarse:min-h-11 text-sm text-[var(--accent-text)] hover:underline underline-offset-2">See all new handouts</Link>}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
