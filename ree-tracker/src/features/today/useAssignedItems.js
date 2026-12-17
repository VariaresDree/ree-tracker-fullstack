// The assigned sets, for Today's exam action: undefined while they load, null
// when they can't be read (offline). The request is the one the "New exam" line
// shares (assignedExamsApi keeps it 30 s).
import { useEffect, useState } from 'react';
import { listAssignedBoard } from '../assigned-exams/assignedExamsApi';

export function useAssignedItems({ enabled = true } = {}) {
  const [items, setItems] = useState(undefined);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    listAssignedBoard().then((r) => { if (live) setItems(r.items || []); }, () => { if (live) setItems(null); });
    return () => { live = false; };
  }, [enabled]);
  return enabled ? items : null;
}
