// Admin › Assigned exams › Proofread (?proof=<id>): every item of a set in the
// order learners get it, as the reviewer checks it before they do. Each item
// shows its choices with the key marked, the explanation as learners read it,
// what keeps it from the app's layout (a key that is no choice, a missing Key
// idea, Solution or Answer line), and, once learners have sat it, how it went
// on first tries and the wrong choice picked most. Edit opens the question;
// a save reads the set again.
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, EmptyState, SectionHeader, SegmentedControl, Skeleton } from '../../../components/ui';
import { BarChart3, ChevronLeft, Pencil } from '../../../components/ui/icons';
import QuestionEditModal from '../../library/QuestionEditModal';
import { fetchQuestionById, updateQuestionInBank } from '../../../services/dbQueries';
import { plainError } from '../../shared-quizzes/quizFilesApi';
import { getAdminExamProof } from '../assignedExamsApi';
import LatexRenderer from '../../../components/LatexRenderer';
import ItemProof from './ItemProof';

const LOW = 50;

function Stats({ stats }) {
  if (!stats) return null;
  return (
    <p className="text-xs text-muted2">
      {stats.correct} of {stats.answered} right on first tries ({stats.pct}%)
      {stats.topWrong && <>{' · '}most picked wrong: <span className="text-textMain"><LatexRenderer content={stats.topWrong.text} inline /></span> ({stats.topWrong.count})</>}
    </p>
  );
}

export default function ProofreadSet({ examId, onBack, onResults }) {
  const [state, setState] = useState({ data: null, error: '' });
  const [show, setShow] = useState('all');
  const [editing, setEditing] = useState(null);
  const [edit, setEdit] = useState({ saving: false, error: '' });
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => getAdminExamProof(examId).then(
    (data) => setState({ data, error: '' }),
    (err) => setState({ data: null, error: plainError(err) }),
  ), [examId]);
  useEffect(() => { load(); }, [load]);

  const items = useMemo(() => state.data?.items || [], [state.data]);
  const withProblems = items.filter((i) => i.problems.length > 0);
  const low = items.filter((i) => i.stats && i.stats.pct < LOW);
  const shown = show === 'problems' ? withProblems : show === 'low' ? low : items;

  const onEdit = async (item) => {
    setBusyId(item.question.id);
    try {
      setEditing(await fetchQuestionById(item.question.id));
      setEdit({ saving: false, error: '' });
    } catch (err) {
      toast.error(`Couldn’t open that question: ${plainError(err)}`);
    }
    setBusyId(null);
  };
  const saveEdit = async (q) => {
    setEdit({ saving: true, error: '' });
    try {
      await updateQuestionInBank(q.id, q);
      toast.success('Saved. Learners get the change from their next sitting.');
      setEditing(null);
      setEdit({ saving: false, error: '' });
      load();
    } catch (err) {
      setEdit({ saving: false, error: `Couldn’t save: ${plainError(err)}` });
    }
  };

  const back = (
    <Button variant="ghost" size="sm" onClick={onBack}>
      <ChevronLeft size={16} strokeWidth={2} aria-hidden="true" /> All assigned exams
    </Button>
  );
  if (state.error) return <EmptyState title="Couldn’t load the set" description={state.error} action={back} />;
  if (!state.data) return <div className="flex flex-col gap-3"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-40" /><Skeleton className="h-40" /></div>;

  const { exam, missing } = state.data;
  const options = [
    { value: 'all', label: `All · ${items.length}` },
    { value: 'problems', label: `Has a problem · ${withProblems.length}` },
    ...(exam.takers > 0 ? [{ value: 'low', label: `Under ${LOW}% right · ${low.length}` }] : []),
  ];
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={exam.title}
        description={`Proofread · ${exam.itemCount} items in the order learners get them. Check each key and explanation; Edit fixes one in the bank.`}
        actions={(
          <>
            {exam.status === 'published' && onResults && (
              <Button variant="secondary" size="sm" onClick={() => onResults(exam.id)}>
                <BarChart3 size={14} strokeWidth={1.75} aria-hidden="true" /> Results
              </Button>
            )}
            {back}
          </>
        )}
      />
      <p role="status" className="text-sm text-textMain">
        {withProblems.length === 0
          ? 'Every item has a key among its choices and an explanation in the app’s layout.'
          : `${withProblems.length} ${withProblems.length === 1 ? 'item has a problem' : 'items have a problem'}.`}
        {missing > 0 && ` ${missing} ${missing === 1 ? 'question was' : 'questions were'} deleted from the bank and left the set.`}
      </p>
      <SegmentedControl label="Show" size="sm" value={show} onChange={setShow} options={options} className="sm:max-w-xl" />
      {shown.length === 0 ? (
        <EmptyState compact title="Nothing here" description={show === 'problems' ? 'No item has a problem.' : 'No item is under half right.'} />
      ) : (
        <ol aria-label="Items" className="flex flex-col gap-3">
          {shown.map((item) => (
            <ItemProof
              key={item.question.id}
              label={`Item ${item.n}`}
              meta={item.question.subtopic || null}
              text={item.question.text}
              options={item.question.options}
              answer={item.question.answer}
              explanation={item.question.fixedExplanation}
              problems={item.problems}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <Stats stats={item.stats} />
                <Button size="sm" variant="secondary" onClick={() => onEdit(item)} disabled={busyId === item.question.id} aria-label={`Edit item ${item.n}`}>
                  <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit
                </Button>
              </div>
            </ItemProof>
          ))}
        </ol>
      )}
      <QuestionEditModal
        question={editing}
        onChange={setEditing}
        onClose={() => setEditing(null)}
        onSave={saveEdit}
        saving={edit.saving}
        error={edit.error}
      />
    </div>
  );
}
