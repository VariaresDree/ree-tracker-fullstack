// src/features/notebook/NotebookTab.jsx
//
// Library › Notebook: your mistakes (every question you got wrong, why, and
// whether it's fixed), your notes on questions and formula cards, and the
// questions you reported (in Settings until 2026-12-23). The part open is in ?view=.
import useTabParam from '../../hooks/useTabParam';
import { SectionHeader, SegmentedControl } from '../../components/ui';
import YourReports from '../account/YourReports';
import MistakesPanel from './MistakesPanel';
import NotesPanel from './NotesPanel';

const VIEWS = [
  { value: 'mistakes', label: 'Mistakes', about: 'What you got wrong, with solutions. Tag why, then practise the ones still open.' },
  { value: 'notes', label: 'My notes', about: 'Your own notes on questions and formula cards, newest first.' },
  { value: 'reports', label: 'Reports', about: 'Questions you reported with Report a problem, and what was done about each.' },
];

export default function NotebookTab({ currentUser, isOnline }) {
  const [view, setView] = useTabParam(VIEWS.map((v) => v.value), 'mistakes', 'view');
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        divider
        title="Notebook"
        description={VIEWS.find((v) => v.value === view).about}
        actions={<SegmentedControl label="Notebook section" value={view} onChange={setView} options={VIEWS.map(({ value, label }) => ({ value, label }))} />}
      />
      {view === 'mistakes' && <MistakesPanel currentUser={currentUser} isOnline={isOnline} />}
      {view === 'notes' && <NotesPanel isOnline={isOnline} />}
      {view === 'reports' && <YourReports />}
    </div>
  );
}
