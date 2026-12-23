// A battle night's lobby: the countdown where an ordinary battle has Start.
// `night` is on this device's clock (useBattleSocket).
import { useEffect, useState } from 'react';
import { formatClock } from '../../utils/time';
import { useWakeLock } from '../focus/useWakeLock';
import { nightClock } from './nightTime';

export default function LobbyClock({ night, players }) {
  // A phone that locks while waiting drops out, and comes back as a late joiner.
  useWakeLock(true);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const at = night.goAt ?? (now < night.startsAt ? night.startsAt : null);
  const missing = night.minPlayers - players;
  const secs = at == null ? null : Math.max(0, Math.ceil((at - now) / 1000));
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      {secs == null
        ? <p className="text-h2 text-textMain" role="status">Waiting for {missing === 1 ? 'one more player' : 'more players'}</p>
        : <p className="text-h2 text-textMain tabular-nums" role="timer">Starts in {formatClock(secs)}</p>}
      <p className="text-sm text-muted2">
        {secs == null
          ? `It starts as soon as three are here, with the full time. Called off at ${nightClock(night.waitUntil)} otherwise.`
          : missing > 0 ? `It starts by itself, and needs ${missing} more ${missing === 1 ? 'player' : 'players'}.` : 'It starts by itself. Keep this page open.'}
      </p>
    </div>
  );
}
