// src/components/BattleReadyBar.jsx
//
// "Battle results are in: you came 2nd of 5", on whatever screen a player went to while the
// others finished. Held back over an exam: only MainLayout draws it. Loaded only when there is
// a battle to wait for (store/battleWait).
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useBattleSocket } from '../hooks/useBattleSocket';
import { placeLabel } from '../features/exams/battleModes';
import { useBattleWait } from '../store/battleWait';
import { Button } from './ui';
import { X } from './ui/icons';

const TOAST = 'battle-ready';

export default function BattleReadyBar({ battleId, uid }) {
  const navigate = useNavigate();
  const endWait = useBattleWait((s) => s.endWait);
  const { results } = useBattleSocket(battleId);
  const mine = results?.find((r) => r.id === uid);
  const said = results && (mine ? `Battle results are in: you came ${placeLabel(mine.placement, results.length)}.` : 'Battle results are in.');

  useEffect(() => {
    if (!said) return undefined;
    toast(() => (
      <span className="flex items-center gap-2">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>{said}</span>
          <Button size="sm" onClick={() => { endWait(battleId); navigate(`/battle/${battleId}`); }}>See places</Button>
        </span>
        <Button size="icon" variant="ghost" aria-label="Close" className="shrink-0" onClick={() => endWait(battleId)}>
          <X size={16} strokeWidth={1.75} aria-hidden="true" />
        </Button>
      </span>
    ), { id: TOAST, duration: Infinity });
    // Closed, or gone into an exam: it comes back after one, until it is closed.
    return () => toast.dismiss(TOAST);
  }, [said, battleId, endWait, navigate]);

  return null;
}
