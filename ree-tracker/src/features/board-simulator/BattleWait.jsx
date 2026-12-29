// src/features/board-simulator/BattleWait.jsx
//
// A battle's results while others are still answering: how many have finished, who hasn't, when
// the places come, and something to do until then. In 9 of the first 22 battles the first to
// finish waited 17 minutes or more, on a screen with nothing on it (2026-12-29).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, StatusPill } from '../../components/ui';
import { Play } from '../../components/ui/icons';
import { useTodayLoop } from '../../hooks/useTodayLoop';
import { formatTimeOfDay } from '../../utils/time';
import { launchPractice, quickReviewPreset, todayLoopPreset } from '../active-recall/presets';

/** "Ben", "Ben and Carla", "Ben, Carla and 3 others". */
const names = (people) => {
  const all = people.map((p) => p.displayName);
  if (all.length <= 2) return all.join(' and ');
  return all.length === 3 ? `${all[0]}, ${all[1]} and ${all[2]}` : `${all[0]}, ${all[1]} and ${all.length - 2} others`;
};

export default function BattleWait({ participants = [], uid, resultsBy, due, submitPending, onCheck }) {
  // Ours is on its way to the server, or there.
  const left = participants.filter((p) => !p.finished && p.id !== uid);
  const here = left.filter((p) => p.connected !== false);
  const away = left.filter((p) => p.connected === false);
  const who = [here.length > 0 && `${names(here)} still answering`, away.length > 0 && `${names(away)} offline`].filter(Boolean).join(', ');
  return (
    <div className="flex flex-col gap-2 min-w-0">
      {participants.length > 0 && (
        <div role="status" className="min-w-0">
          <p className="text-h3 text-textMain tabular-nums">{left.length > 0 ? `${participants.length - left.length} of ${participants.length} finished` : 'Everyone has finished'}</p>
          <p className="text-sm text-muted2 [overflow-wrap:anywhere]">{left.length > 0 ? `${who}.` : 'Working out the places…'}</p>
        </div>
      )}
      {resultsBy && !due && left.length > 0 && <p className="text-sm text-textMain">Places by {formatTimeOfDay(resultsBy)} at the latest, even if someone has left. The answer key opens with them.</p>}
      {due && onCheck && <Button size="sm" variant="secondary" className="self-start" onClick={onCheck}>Check for results</Button>}
      {submitPending && <StatusPill tone="amber">Reconnecting to send your answers…</StatusPill>}
    </div>
  );
}

// A full room submits together, and the places come first: the loop is asked for after them.
const ASK_AFTER_MS = 3000;

/** Today's loop, or ten mixed questions once it is done. The server keeps the battle's own out of both. */
export function WhileYouWait({ online, disabled }) {
  const navigate = useNavigate();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAsk(true), ASK_AFTER_MS);
    return () => clearTimeout(t);
  }, []);
  const loop = useTodayLoop({ enabled: ask && online });
  const hasLoop = loop?.items?.length > 0;
  const looking = !ask || loop === undefined;
  return (
    <Button disabled={disabled || looking} loading={looking && !disabled} onClick={() => launchPractice(navigate, hasLoop ? todayLoopPreset(loop) : quickReviewPreset(10))}>
      <Play size={16} strokeWidth={1.75} aria-hidden="true" /> {looking || hasLoop ? 'Do Today’s loop while you wait' : 'Do ten questions while you wait'}
    </Button>
  );
}
