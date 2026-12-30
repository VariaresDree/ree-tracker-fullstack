// src/pages/Library.jsx
//
// The learner's study material in one place. It opens on a front page (2026-12-24,
// features/library-home), then a tab for each section in the owner's order (2026-11-16):
// Handouts (with the learner's own links under them), My files, Quizzes, Lessons
// (a summary of every topic and subtopic), Formula cards, Units and tools,
// Notebook and Bookmarks. (This
// was "Materials Hub"; the old "Module Library" was the question-bank
// authoring tool and moved to Admin.) Handouts are read-only here; uploading
// and organising them is an Admin tab.
// Nine tabs only fit a wide window, so below that there is no row (2026-12-29): the front
// page is the menu, and a section has "All of Library" at its top, as Settings does.
// The tab lives in ?tab=; an old /materials deep link arrives with
// { search, kind } state for the formula cards (routes/legacyRoutes.js), or
// { subject, topic } to open them at a topic (features/reference/topicCards.js).
import { Suspense, useEffect, useRef, useState } from 'react';
import { lazy } from '../utils/lazyWithRetry';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import useMediaQuery from '../hooks/useMediaQuery';
import useTabParam from '../hooks/useTabParam';
import { Page, PageHeader, Tabs, TabPanel, Skeleton, SectionHeader } from '../components/ui';
import { ChevronLeft } from '../components/ui/icons';
import ErrorBoundary from '../components/ErrorBoundary';
import { useOverlays } from '../store/overlays';
import LibraryHome from '../features/library-home/LibraryHome';
import { ALL, TABS, tileId } from '../features/library-home/sections';

// Names alone: with their icons the last two were off the end of the row even at 1,280 px.
const ROW = TABS.map(({ id, label }) => ({ id, label }));

// Each tab loads when it's opened. The formula cards, notebook and bookmarks bring
// the maths typesetter (116 kB), which reading a handout never needs; the quizzes
// bring a parser. src/test/screenDownloads.test.js holds it to that.
const CloudVaultTab = lazy(() => import('../features/materials/CloudVaultTab'));
const MaterialViewer = lazy(() => import('../features/materials/MaterialViewer'));
const ReferenceBrowser = lazy(() => import('../features/reference/ReferenceBrowser'));
const NotebookTab = lazy(() => import('../features/notebook/NotebookTab'));
const BookmarkVaultTab = lazy(() => import('../features/vault/BookmarkVaultTab'));
const QuizLauncherTab = lazy(() => import('../features/quiz-launcher/QuizLauncherTab'));
const SharedQuizzes = lazy(() => import('../features/shared-quizzes/SharedQuizzes'));
// The learner's own links (CELE round), under the handouts: lazy, like the quizzes.
const LinksTab = lazy(() => import('../features/links/LinksTab'));
const ConversionTab = lazy(() => import('../features/conversion/ConversionTab'));
const MyFilesTab = lazy(() => import('../features/my-files/MyFilesTab'));
const LessonsTab = lazy(() => import('../features/lessons/LessonsTab'));

const TabFallback = () => <div className="flex flex-col gap-3"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /></div>;

export default function Library() {
  const { currentUser } = useAuth();
  const isOnline = useNetworkStatus();
  const location = useLocation();
  const navigate = useNavigate();
  const deepLink = location.state || {};
  // A deep link into the formula cards (a search, or a topic) that names no tab still
  // opens them, and the old Links tab (?tab=links) is now part of Handouts.
  const toCards = !!(deepLink.search || deepLink.topic);
  // An open handout is in the URL (?material=<id>), pushed: Back closes it
  // (it used to leave Library), and a reload or a shared link reopens it once
  // the handouts have loaded.
  const [params, setParams] = useSearchParams();
  const materialId = params.get('material');
  const wantsLinks = params.get('tab') === 'links' || params.get('view') === 'links';
  const [tab] = useTabParam(TABS.map((t) => t.id), toCards ? 'formulas' : ALL);
  // The front page has an address of its own: a section's folder or search doesn't follow.
  // A section always names itself, and from a search it is a step, so Back returns there.
  const setTab = (id) => {
    if (id === ALL) { navigate('/library', { replace: true }); return; }
    setParams((prev) => { const p = new URLSearchParams(prev); p.delete('q'); p.set('tab', id); return p; }, { replace: !params.get('q') });
  };
  const small = useMediaQuery('(max-width: 1279px)');
  // Formula cards being studied or drilled have the screen to themselves.
  const inSession = useOverlays((s) => s.sessionOpen);
  const sectionRef = useRef(null);
  const linksRef = useRef(null);
  useEffect(() => {
    if (!wantsLinks || tab !== 'handouts') return undefined;
    // After the lazy section has had a moment to render.
    const t = setTimeout(() => linksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    return () => clearTimeout(t);
  }, [wantsLinks, tab]);
  const [viewingMaterial, setViewingMaterial] = useState(null);
  // Whether this visit pushed the ?material= entry: then Close is Back, so
  // the history doesn't fill with copies of the list.
  const pushedRef = useRef(false);
  const openMaterial = (m) => {
    setViewingMaterial(m);
    if (String(m.id) !== materialId) {
      pushedRef.current = true;
      setParams((prev) => { const p = new URLSearchParams(prev); p.set('tab', 'handouts'); p.set('material', String(m.id)); return p; });
    }
  };
  const closeMaterial = () => {
    setViewingMaterial(null);
    if (pushedRef.current) { pushedRef.current = false; navigate(-1); return; }
    setParams((prev) => { const p = new URLSearchParams(prev); p.delete('material'); p.set('tab', 'handouts'); return p; }, { replace: true });
  };

  // A section opened from the front page starts at its top, with the keyboard on it;
  // coming back, the keyboard returns to its tile.
  const before = useRef(tab);
  useEffect(() => {
    const left = before.current;
    before.current = tab;
    if (left === tab) return;
    if (tab === ALL) {
      if (small) document.getElementById(tileId(left))?.focus({ preventScroll: true });
      return;
    }
    if (left !== ALL) return;
    window.scrollTo?.(0, 0);
    (small ? sectionRef.current : document.getElementById(`library-tab-${tab}`))?.focus({ preventScroll: true });
  }, [tab, small]);
  // Back to the front page the way it was come by, so Back afterwards leaves Library.
  const toFront = (e) => {
    if (!location.state?.fromFront) return;
    e.preventDefault();
    navigate(-1);
  };

  // Addresses from when Library opened on Handouts, which name only what's inside it.
  if (!params.get('tab') && (materialId || params.get('folder') || wantsLinks) || params.get('tab') === 'links') {
    const p = new URLSearchParams(params);
    p.set('tab', 'handouts');
    if (wantsLinks) p.set('view', 'links');
    return <Navigate to={{ search: `?${p}` }} state={location.state} replace />;
  }

  const body = (
    <>
      {tab === ALL && <LibraryHome />}

      {tab === 'formulas' && (
        <div className="animate-in fade-in slide-in-from-bottom-2 flex flex-col gap-4">
          {!inSession && <SectionHeader title="Formula cards" description="Every formula and constant by topic, to look up or drill." />}
          <ErrorBoundary name="Formula cards"><Suspense fallback={<TabFallback />}><ReferenceBrowser
            // A new deep link opens afresh, even with Formula cards already open.
            key={deepLink.topic ? `${deepLink.subject}|${deepLink.topic}` : deepLink.search || 'browse'}
            initialSearch={deepLink.search || ''}
            initialKind={deepLink.kind || 'all'}
            initialSubject={deepLink.subject || null}
            initialTopic={deepLink.topic || null}
          /></Suspense></ErrorBoundary>
        </div>
      )}

      {tab === 'lessons' && (
        <ErrorBoundary name="Lessons">
          <Suspense fallback={<TabFallback />}>
            <LessonsTab />
          </Suspense>
        </ErrorBoundary>
      )}

      {tab === 'handouts' && (
        <div className="flex flex-col gap-10">
          <ErrorBoundary name="Handouts"><Suspense fallback={<TabFallback />}><CloudVaultTab currentUser={currentUser} isAdmin={false} onViewMaterial={openMaterial} openMaterialId={materialId} /></Suspense></ErrorBoundary>
          {/* Your own links sit with the handouts: what your reviewer shares
              above, what you keep below. */}
          <div ref={linksRef} id="your-links" className="scroll-mt-24">
            <ErrorBoundary name="Your links">
              <Suspense fallback={<Skeleton className="h-40 w-full" />}>
                <LinksTab embedded />
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      )}

      {tab === 'bookmarks' && (
        <ErrorBoundary name="Bookmarks"><Suspense fallback={<TabFallback />}><BookmarkVaultTab currentUser={currentUser} isOnline={isOnline} /></Suspense></ErrorBoundary>
      )}

      {tab === 'notebook' && (
        <ErrorBoundary name="Notebook"><Suspense fallback={<TabFallback />}><NotebookTab currentUser={currentUser} isOnline={isOnline} /></Suspense></ErrorBoundary>
      )}

      {tab === 'files' && (
        <ErrorBoundary name="My files">
          <Suspense fallback={<Skeleton className="h-64" />}>
            <MyFilesTab />
          </Suspense>
        </ErrorBoundary>
      )}

      {tab === 'conversion' && (
        <ErrorBoundary name="Units and tools">
          <Suspense fallback={<Skeleton className="h-64" />}>
            <ConversionTab />
          </Suspense>
        </ErrorBoundary>
      )}

      {tab === 'quizzes' && (
        <ErrorBoundary name="Quizzes">
          <Suspense fallback={<div className="flex flex-col gap-3"><Skeleton className="h-40" /><Skeleton className="h-16" /></div>}>
            <QuizLauncherTab shared={<ErrorBoundary name="Shared quizzes"><Suspense fallback={null}><SharedQuizzes /></Suspense></ErrorBoundary>} />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
  const section = TABS.find((t) => t.id === tab);

  return (
    <Page>
      {/* Over the list, never instead of it: the list keeps its folder and scroll. */}
      {viewingMaterial && materialId && String(viewingMaterial.id) === materialId && (
        <ErrorBoundary name="Handout"><Suspense fallback={null}><MaterialViewer material={viewingMaterial} onClose={closeMaterial} /></Suspense></ErrorBoundary>
      )}

      {small && tab !== ALL ? <h1 className="sr-only">Library</h1> : <PageHeader title="Library" />}

      {!small ? (
        <>
          <Tabs id="library" label="Library sections" active={tab} onChange={setTab} tabs={ROW} />
          <TabPanel id="library" active={tab}>{body}</TabPanel>
        </>
      ) : tab === ALL ? body : (
        <div>
          {!inSession && <Link to="/library" replace onClick={toFront} className="inline-flex items-center gap-1 min-h-11 mb-2 text-sm font-medium text-muted2 hover:text-textMain">
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> All of Library
          </Link>}
          <div ref={sectionRef} role="region" aria-label={`Library: ${section.label}`} tabIndex={-1} className="outline-hidden min-w-0">{body}</div>
        </div>
      )}
    </Page>
  );
}
