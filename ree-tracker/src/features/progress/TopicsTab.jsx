// src/features/progress/TopicsTab.jsx
//
// Progress › Topics, three views of the same topics one switch apart:
//   Results   how often you're right in each, and accuracy per subject
//   Syllabus  the Read / Watched / Drilled checklist (its own tab until 2026-12-22)
//   Question bank  how much of the bank you've answered, and whether it's new
// The switch and its ?view= are the page's (pages/Progress.jsx).
import { useNavigate } from 'react-router-dom';
import { lazy } from '../../utils/lazyWithRetry';
import { drillPreset, launchPractice } from '../active-recall/presets';

const TopicResults = lazy(() => import('./TopicResults'));
const SubjectAccuracy = lazy(() => import('../analytics/sections/SubjectAccuracy'));
const SyllabusTab = lazy(() => import('../syllabus/SyllabusTab'));
const BankCoverage = lazy(() => import('./BankCoverage'));

export default function TopicsTab({ view, stats }) {
  const navigate = useNavigate();
  // The exam date only feeds the pace lines.
  if (view === 'bank') return <BankCoverage examDate={stats?.examDate ?? null} />;
  if (view === 'syllabus') return <SyllabusTab examDate={stats?.examDate ?? null} />;
  return (
    <div className="flex flex-col gap-6">
      <TopicResults stats={stats} onPractise={(topic, subject) => launchPractice(navigate, drillPreset({ topic, subject }))} />
      <SubjectAccuracy />
    </div>
  );
}
