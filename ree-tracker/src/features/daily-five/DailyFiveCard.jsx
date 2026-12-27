// Today's five: what it is and the way in, or how it went and how the class did. The same card
// on Today, on its own page and at the end of the session that finished it.
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Card, CardTitle } from '../../components/ui';
import { Check, Share2, Users, X } from '../../components/ui/icons';
import { itemsPreset, launchPractice } from '../active-recall/presets';
import { getFiveQuestions, shareFive } from './dailyFive';

const NUMBER = ['None', 'One', 'Two', 'Three', 'Four', 'Five'];

/** The class, for someone who hasn't finished, then for someone who has. */
const classLine = ({ done, average }, finished) => {
  if (!finished) return done === 0 ? 'Be the first to finish today.' : `${done} finished so far today.`;
  if (average != null) return `Class average: ${average}, from ${done} so far.`;
  return done === 1 ? 'You’re the first to finish today.' : `${done} finished so far. The class average shows once three have.`;
};

function Mark({ right, n }) {
  const Icon = right ? Check : X;
  return (
    <li className="size-8 rounded-full grid place-items-center border border-border2 text-sm tabular-nums text-muted2"
      style={right == null ? undefined : { color: right ? 'var(--accent-success)' : 'var(--accent-danger)', borderColor: 'currentColor' }}>
      {right == null ? <span aria-hidden="true">{n}</span> : <Icon size={16} strokeWidth={2.25} aria-hidden="true" />}
      <span className="sr-only">Question {n}: {right == null ? 'not answered yet' : right ? 'right' : 'wrong'}</span>
    </li>
  );
}

export default function DailyFiveCard({ five, main = false }) {
  const navigate = useNavigate();
  const headingId = useId();
  const [busy, setBusy] = useState(false);
  const { marks } = five;
  const left = marks.filter((m) => m === null).length;
  const finished = left === 0;
  const right = marks.filter(Boolean).length;

  const start = async () => {
    setBusy(true);
    try {
      const { questions } = await getFiveQuestions();
      launchPractice(navigate, { ...itemsPreset(questions, { keepOrder: true }), daily: true });
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'You’re offline. Today’s five needs a connection.' : err?.message || 'Couldn’t open the questions. Try again.');
      setBusy(false);
    }
  };

  return (
    <Card as="section" padding="md" aria-labelledby={headingId} className="flex flex-col gap-3">
      <CardTitle id={headingId} className="flex items-center gap-2">
        <Users size={18} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-signal)]" /> Today’s five
      </CardTitle>
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-textMain">
          {finished ? `You got ${right} of ${marks.length}` : left < marks.length ? `${NUMBER[left] ?? left} left` : 'The same five questions for the whole class'}
        </p>
        <p className="text-sm text-muted2">{classLine(five, finished)}</p>
      </div>
      {left < marks.length && <ol className="flex gap-2">{marks.map((m, i) => <Mark key={i} right={m} n={i + 1} />)}</ol>}
      <div className="flex flex-wrap items-center gap-2">
        {!finished && <Button variant={main ? 'primary' : 'secondary'} onClick={start} loading={busy} disabled={busy}>{left < marks.length ? 'Carry on' : 'Answer all five'}</Button>}
        <Button variant={finished ? 'secondary' : 'ghost'} onClick={() => shareFive(five)}>
          <Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> {finished ? 'Share your result' : 'Share'}
        </Button>
      </div>
    </Card>
  );
}
