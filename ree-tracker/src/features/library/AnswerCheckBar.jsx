// Admin › Question bank › Review: the calculations no second model has checked,
// and one button to check them (2026-12-28). Questions pasted from another AI
// never had a check, and one that failed in the generator left no trace, so
// Accept all published wrong keys with the rest. What the check finds goes on
// each question; it corrects nothing itself.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, ProgressIndicator } from '../../components/ui';
import { verifyQuestions } from '../../services/geminiApi';
import { saveAnswerChecks } from '../../services/dbQueries';
import { noteForCheck, wasChecked } from '../admin/ai/answerCheck';

const CHUNK = 10;

export default function AnswerCheckBar({ items, onChecked }) {
  const [run, setRun] = useState(null); // { done, total } while checking

  const check = async () => {
    const todo = items;
    let done = 0;
    let toLookAt = 0;
    setRun({ done, total: todo.length });
    try {
      for (let i = 0; i < todo.length; i += CHUNK) {
        const answers = (await verifyQuestions(todo.slice(i, i + CHUNK))).filter((q) => wasChecked(q.check));
        const found = answers.map((q) => ({ id: q.id, note: noteForCheck(q.check) }));
        if (found.length) {
          await saveAnswerChecks(found);
          onChecked(found);
        }
        done += found.length;
        toLookAt += found.filter((f) => f.note).length;
        setRun({ done: Math.min(i + CHUNK, todo.length), total: todo.length });
      }
      toast.success(`${done} checked: ${done - toLookAt} agree, ${toLookAt} to look at.`);
    } catch (err) {
      toast.error(`Stopped: ${err?.message || 'the check failed.'} ${done} checked; try the rest later.`);
    } finally {
      setRun(null);
    }
  };

  if (!run && !items.length) return null;
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap border border-border bg-surface2/40 rounded-[var(--radius-default)] px-4 py-3">
      {run ? (
        <div className="flex-1 min-w-0">
          <ProgressIndicator value={run.done} max={run.total} label="Double-checking answers. Keep this page open." showValue />
        </div>
      ) : (
        <>
          <p className="text-xs text-muted2 min-w-0 flex-1 basis-60">
            <span className="font-bold text-textMain">{items.length}</span> calculation{items.length === 1 ? ' hasn’t' : 's haven’t'} had the answer checked by a second AI, so Accept all leaves {items.length === 1 ? 'it' : 'them'} out.
          </p>
          <Button size="sm" onClick={check}>Double-check {items.length} answer{items.length === 1 ? '' : 's'}</Button>
        </>
      )}
    </div>
  );
}
