// src/features/today/BoardDateFix.jsx
//
// A saved exam date that is near a board sitting but isn't one of its days
// (typed before PRC published the schedule) makes the countdown and the study
// plan wrong. Today offers the real date, once per saved date on this device.
//
// `ask`: no date at all, on an account past being new. The board dates as buttons,
// one tap each (2026-12-26): the form that asked before sat in Getting started, and
// 31 of 36 learners never filled it in.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Card } from '../../components/ui';
import { useStore } from '../../store/useStore';
import { todayManila } from '../../utils/manilaDate';
import { boardLabel, boardMeantBy, shortDay, upcomingBoards } from '../account/boardDates';
import { dateLaterKey } from '../onboarding/tourKey';

const keepKey = (uid, date) => (date ? `ree_examdate_kept:${uid}:${date}` : dateLaterKey(uid));
const kept = (uid, date) => {
  try { return localStorage.getItem(keepKey(uid, date)) === '1'; } catch { return false; }
};

export default function BoardDateFix({ uid, examDate, ask = false }) {
  const saveExamConfig = useStore((s) => s.saveExamConfig);
  const [keptNow, setKeptNow] = useState(null); // the key just kept, for private mode
  const [busy, setBusy] = useState(false);
  const today = todayManila();
  const board = boardMeantBy(examDate, today);
  const asking = ask && !examDate;
  if (!uid || (!board && !asking) || keptNow === keepKey(uid, examDate) || kept(uid, examDate)) return null;

  const use = async (date) => {
    setBusy(true);
    try {
      const saved = await saveExamConfig({ examDate: date });
      toast.success(saved?.queued ? 'Saved on this device. It syncs when you reconnect.' : `Exam date set to ${shortDay(date)}. ${asking ? 'Next, make your study plan' : 'If you have a study plan, make it again'} in Progress › Study plan.`);
    } catch {
      toast.error('Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const keep = () => {
    try { localStorage.setItem(keepKey(uid, examDate), '1'); } catch { /* private mode: hide for this view only */ }
    setKeptNow(keepKey(uid, examDate));
  };

  return (
    <Card variant="inset" as="section" aria-label="Check your exam date" className="p-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-textMain min-w-0 flex-1 basis-60">
        {asking ? 'When is your board exam? It sets your countdown and study plan.' : <>PRC set the REE board for {boardLabel(board)}. Your date is {shortDay(examDate)}.</>}
      </p>
      <div className="flex flex-wrap gap-2">
        {asking
          ? upcomingBoards(today).map((b) => <Button key={b.date} size="sm" variant="secondary" onClick={() => use(b.date)} disabled={busy}>{boardLabel(b)}</Button>)
          : <Button size="sm" variant="secondary" onClick={() => use(board.date)} loading={busy}>Use {shortDay(board.date)}</Button>}
        {asking && <Button size="sm" variant="ghost" as={Link} to="/account#exam-plan">Another date</Button>}
        <Button size="sm" variant="ghost" onClick={keep} disabled={busy}>{asking ? 'Later' : 'Keep mine'}</Button>
      </div>
    </Card>
  );
}
