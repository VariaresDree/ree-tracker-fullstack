// src/features/library/BankTotals.jsx
//
// How many questions the bank holds, on one line above its search. Four large tiles and
// three tables used to stand there, and the search was 1,550 px down on a phone.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { RefreshCw } from '../../components/ui/icons';

const PARTS = [['math', 'Mathematics'], ['esas', 'ESAS'], ['ee', 'EE']];

export default function BankTotals({ stats, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      await onRefresh();
      toast.success('Question counts refreshed.');
    } catch {
      toast.error('Couldn’t refresh the counts. Try again.');
    }
    setBusy(false);
  };
  const n = (key) => (stats?.[key] || 0).toLocaleString();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <p className="text-sm text-textMain tabular-nums"><strong className="font-semibold">{n('total')}</strong> questions</p>
      <ul className="flex flex-wrap gap-x-4 text-sm text-muted2 tabular-nums">
        {PARTS.map(([key, label]) => <li key={key}>{label} <span className="text-textMain">{n(key)}</span></li>)}
      </ul>
      <Button size="sm" variant="ghost" loading={busy} disabled={busy} onClick={refresh}>
        {!busy && <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />} Refresh counts
      </Button>
    </div>
  );
}
