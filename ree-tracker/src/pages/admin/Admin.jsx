// src/pages/admin/Admin.jsx
//
// The reviewer's side of the app, out of the learners' way. It opens on what needs
// you, with every screen under it in three groups (features/admin/sections.js); a
// screen then carries its own group's tabs and a way back. All nine used to be one
// row of tabs, three of them out of sight on a phone, and it opened on the question
// bank. Each keeps its ?tab=, so every older link still lands.
// Reached through routes/AdminRoute; every screen is lazy, so a learner's device
// never downloads any of it.
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { lazy } from '../../utils/lazyWithRetry';
import { useAuth } from '../../contexts/AuthContext';
import useTabParam from '../../hooks/useTabParam';
import { Page, PageHeader, Tabs, TabPanel, Skeleton } from '../../components/ui';
import { ChevronLeft } from '../../components/ui/icons';
import AdminHome from '../../features/admin/home/AdminHome';
import { GROUPS, groupOf } from '../../features/admin/sections';
import ErrorBoundary from '../../components/ErrorBoundary';

const QuestionBank = lazy(() => import('./QuestionBank'));
const ExplanationReview = lazy(() => import('../../features/analytics/ExplanationReview'));
const ReferenceAdminV2 = lazy(() => import('../../features/reference/ReferenceAdminV2'));
const CloudVaultTab = lazy(() => import('../../features/materials/CloudVaultTab'));
const MaterialViewer = lazy(() => import('../../features/materials/MaterialViewer'));
const SyllabusAdmin = lazy(() => import('../../features/admin/syllabus/SyllabusAdmin'));
const AiStatusPanel = lazy(() => import('../../features/admin/ai/AiStatusPanel'));
const AppHealthPanel = lazy(() => import('../../features/admin/health/AppHealthPanel'));
const LearnersPanel = lazy(() => import('../../features/admin/learners/LearnersPanel'));
const ProfilesPanel = lazy(() => import('../../features/admin/learners/ProfilesPanel'));
const AssignedExamsAdmin = lazy(() => import('../../features/assigned-exams/admin/AssignedExamsAdmin'));

const IDS = GROUPS.flatMap((g) => g.sections.map((s) => s.id));

const TabFallback = () => (
  <div className="flex flex-col gap-3"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-64" /></div>
);

export default function Admin() {
  const { currentUser } = useAuth();
  const [tab] = useTabParam(IDS, null);
  const group = groupOf(tab);
  const { state } = useLocation();
  const navigate = useNavigate();
  // Another screen of the group. It keeps where you came from, and drops the last
  // screen's own ?view=.
  const setTab = (id) => navigate(`/admin?tab=${id}`, { replace: true, state });
  // Opened from the front page: the way back is Back, so the history doesn't fill up.
  const toHome = (e) => {
    if (!state?.fromAdminHome) return;
    e.preventDefault();
    navigate(-1);
  };

  // A screen opens at its top with the keyboard on it, and coming back lands on its row.
  const pageRef = useRef(null);
  const before = useRef(tab);
  useEffect(() => {
    const left = before.current;
    before.current = tab;
    if (tab && !left) {
      window.scrollTo?.(0, 0);
      pageRef.current?.focus({ preventScroll: true });
    } else if (left && !tab) document.getElementById(`admin-row-${left}`)?.focus();
  }, [tab]);

  const [viewingMaterial, setViewingMaterial] = useState(null);

  if (!group) return <Page><PageHeader title="Admin" /><AdminHome /></Page>;

  return (
    <Page>
      <div ref={pageRef} tabIndex={-1} aria-label={group.label} role="group" className="flex flex-col gap-2 outline-hidden">
      <Link to="/admin" replace onClick={toHome} className="self-start inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-muted2 hover:text-textMain">
        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Admin
      </Link>
      <PageHeader title={group.label} />
      </div>
      <Tabs id="admin" label={`${group.label} sections`} active={tab} onChange={setTab} tabs={group.sections.map(({ id, short, icon }) => ({ id, label: short, icon }))} />

      <TabPanel id="admin" active={tab}>
      <ErrorBoundary name="Admin">
        <Suspense fallback={<TabFallback />}>
          {tab === 'questions' && <QuestionBank />}

          {tab === 'exams' && <AssignedExamsAdmin />}

          {tab === 'learners' && <div className="flex flex-col gap-6"><ProfilesPanel /><LearnersPanel /></div>}

          {tab === 'explanations' && <ExplanationReview />}

          {/* No title of its own: the "Formula cards" tab above already names
              it, and a second "Formula cards" heading repeated it. */}
          {tab === 'references' && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted2">Review AI-generated cards, create and re-categorize cards, manage cited sources, and keep the data debt at zero.</p>
              <ReferenceAdminV2 />
            </div>
          )}

          {tab === 'syllabus' && <SyllabusAdmin />}

          {tab === 'handouts' && (
            <div className="flex flex-col gap-10">
              <CloudVaultTab currentUser={currentUser} isAdmin onViewMaterial={setViewingMaterial} />
            </div>
          )}

          {tab === 'ai' && <AiStatusPanel />}

          {tab === 'health' && <AppHealthPanel />}
        </Suspense>
      </ErrorBoundary>
      </TabPanel>

      {/* Over the list, with its own boundary: the first open loads this chunk, and
          sharing the tabs' Suspense would swap the list for a skeleton and lose its
          scroll. */}
      {tab === 'handouts' && viewingMaterial && (
        <Suspense fallback={null}>
          <MaterialViewer material={viewingMaterial} onClose={() => setViewingMaterial(null)} />
        </Suspense>
      )}
    </Page>
  );
}
