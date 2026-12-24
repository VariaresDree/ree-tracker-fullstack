// src/features/today/BoardDateFix.jsx
//
// A saved exam date that is near a board sitting but isn't one of its days
// (typed before PRC published the schedule) makes the countdown and the study
// plan wrong. Today offers the real date, once per saved date on this device.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Card } from '../../components/ui';
import { useStore } from '../../store/useStore';
import { todayManila } from '../../utils/manilaDate';
import { boardLabel, boardMeantBy, shortDay } from '../account/boardDates';

const keepKey = (uid, date) => `ree_examdate_kept:${uid}:${date}`;
const kept = (uid, date) => {
  try { return localStorage.getItem(keepKey(uid, date)) === '1'; } catch { return false; }
};

export default function BoardDateFix({ uid, examDate }) {
  const saveExamConfig = useStore((s) => s.saveExamConfig);
  const [keptNow, setKeptNow] = useState(null);
  const [busy, setBusy] = useState(false);
  const board = boardMeantBy(examDate, todayManila());
  if (!uid || !board || keptNow === examDate || kept(uid, examDate)) return null;

  const use = async () => {
    setBusy(true);
    try {
      const saved = await saveExamConfig({ examDate: board.date });
      toast.success(saved?.queued ? 'Saved on this device. It syncs when you reconnect.' : `Exam date set to ${shortDay(board.date)}. If you have a study plan, make it again in Progress › Study plan.`);
    } catch {
      toast.error('Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const keep = () => {
    try { localStorage.setItem(keepKey(uid, examDate), '1'); } catch { /* private mode: hide for this view only */ }
    setKeptNow(examDate);
  };

  return (
    <Card variant="inset" as="section" aria-label="Check your exam date" className="p-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-textMain min-w-0 flex-1 basis-60">
        PRC set the REE board for {boardLabel(board)}. Your date is {shortDay(examDate)}.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={use} loading={busy}>Use {shortDay(board.date)}</Button>
        <Button size="sm" variant="ghost" onClick={keep} disabled={busy}>Keep mine</Button>
      </div>
    </Card>
  );
}
