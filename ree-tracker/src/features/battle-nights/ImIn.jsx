// "I'm in" for a battle night, and taking it back. The answer carries who is
// going now, so the names beside it follow.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { Check } from '../../components/ui/icons';
import { signUp } from './nightsApi';

/** `main`: the screen's one main button (the night's own page). */
export default function ImIn({ night, onChange, size, main = false }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      onChange(await signUp(night.id, !night.mine));
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'You’re offline. Try again when you’re connected.' : err?.message || 'Couldn’t save that. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size={size} variant={main && !night.mine ? 'primary' : 'secondary'} aria-pressed={night.mine} onClick={toggle} loading={busy} disabled={busy}>
      {night.mine && <Check size={16} strokeWidth={2} aria-hidden="true" />} I’m in
    </Button>
  );
}
