// Exams › Battles: the coming battle nights. An admin sets, changes and removes
// them here, with the Host form plus a date and a time.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { Button, Card, CardTitle, Modal } from '../../components/ui';
import { CalendarDays, Pencil, Trash2 } from '../../components/ui/icons';
import HostBattleModal from '../exams/HostBattleModal';
import NightCard from './NightCard';
import { removeNight } from './nightsApi';
import { nightWhen, phaseAt } from './nightTime';
import { useNights } from './useNights';

export default function NightsPanel({ isOnline }) {
  const { isAdmin } = useAuth();
  const { nights, now, put, reload } = useNights();
  const [editing, setEditing] = useState(null); // 'new', or the night being changed
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);
  const shown = (nights || []).filter((n) => phaseAt(n, now) !== 'over');

  const remove = async () => {
    setBusy(true);
    try {
      await removeNight(removing.id);
      toast.success('Battle night removed.');
      setRemoving(null);
      reload();
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'You’re offline. Try again when you’re connected.' : err?.message || 'Couldn’t remove it.');
    } finally {
      setBusy(false);
    }
  };

  if (!shown.length && !isAdmin) return null;
  return (
    <>
      {shown.map((night) => (
        <NightCard key={night.id} night={night} now={now} onChange={put} onStale={reload}>
          {isAdmin && phaseAt(night, now) === 'upcoming' && (
            <>
              <Button variant="ghost" onClick={() => setEditing(night)}><Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Change</Button>
              <Button variant="ghost" tone="danger" onClick={() => setRemoving(night)}><Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Remove</Button>
            </>
          )}
        </NightCard>
      ))}
      {isAdmin && (
        <Card as="section" padding="md" aria-labelledby="set-night" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <CardTitle id="set-night">Battle nights</CardTitle>
            <p className="text-sm text-muted2">A battle at a set time. It shows on every learner’s Today and starts by itself.</p>
          </div>
          <Button variant="secondary" className="shrink-0" onClick={() => setEditing('new')}>
            <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" /> Set a battle night
          </Button>
        </Card>
      )}
      {editing && (
        <HostBattleModal
          open
          night={editing === 'new' ? {} : editing}
          onClose={() => setEditing(null)}
          onSaved={reload}
          isOnline={isOnline}
        />
      )}
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remove this battle night?"
        icon={Trash2}
        tone="danger"
        size="sm"
        footer={(
          <>
            <Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={remove} loading={busy} disabled={busy}>Remove</Button>
          </>
        )}
      >
        <p className="text-sm text-muted2 leading-relaxed">
          {removing && <>{nightWhen(removing.startsAt)}{removing.weekly ? ', and every week after it' : ''}. Its link stops working and sign-ups are lost. To skip one week, change its date instead.</>}
        </p>
      </Modal>
    </>
  );
}
