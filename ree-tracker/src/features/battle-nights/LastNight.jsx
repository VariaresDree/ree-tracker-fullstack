// For someone who missed the last battle night: how it went, and its questions to answer now,
// one at a time as in Practice. Where the results message in the group chat leads.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { itemsPreset, launchPractice } from '../active-recall/presets';
import { lastQuestions } from './nightsApi';
import { lastSummary, nightDay } from './nightTime';

export default function LastNight({ night }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const { last } = night;
  const left = last.count - last.answered;

  const start = async () => {
    setBusy(true);
    try {
      const { questions } = await lastQuestions(night.id);
      launchPractice(navigate, itemsPreset(questions, { keepOrder: true }));
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'You’re offline. The questions need a connection.' : err?.message || 'Couldn’t open the questions. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-x-4 gap-y-2 pt-3 border-t border-border">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-textMain">{last.answered > 0 ? `${nightDay(last.at)}’s questions: ${left} left` : `Missed ${nightDay(last.at)}’s battle?`}</p>
        <p className="text-sm text-muted2 [overflow-wrap:anywhere]">{lastSummary(last)}</p>
      </div>
      <Button variant="secondary" size="sm" className="self-start sm:self-center shrink-0" onClick={start} loading={busy} disabled={busy}>{last.answered > 0 ? 'Carry on' : `Answer the same ${last.count}`}</Button>
    </div>
  );
}
