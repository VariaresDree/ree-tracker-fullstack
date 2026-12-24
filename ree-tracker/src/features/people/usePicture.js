// Changing your own picture, from Settings or your profile page: it saves when picked, and shows
// everywhere at once.
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useStore } from '../../store/useStore';
import { apiRequest, updateUserProfile } from '../../services/dbQueries';
import { noteOwnAvatar } from '../../services/analyticsSync';

export const said = (err, what) => (err?.message === '[OFFLINE]' ? `Reconnect to change your ${what}.` : `Couldn’t save your ${what}. Try again.`);

/** The picture now on the account, for everything on this device that shows it. */
export function wearPicture(avatar) {
  const { stats, setStats } = useStore.getState();
  setStats({ ...stats, avatar, photoRemoved: false });
  noteOwnAvatar(avatar);
}

/** `onDone(avatar)` runs once it is saved. `track` is a synced list's trackWrite, when the page shows one. */
export function usePicture(onDone, track = (run) => run()) {
  const [busy, setBusy] = useState(false);
  // `send` gives back the picture now on the account.
  const change = async (send) => {
    setBusy(true);
    try {
      const next = await track(send);
      wearPicture(next);
      onDone(next);
      toast.success('Picture updated.');
    } catch (err) {
      toast.error(said(err, 'picture'));
    }
    setBusy(false);
  };
  return {
    busy,
    choose: (next) => change(() => updateUserProfile({ avatar: next }).then(() => next)),
    usePhoto: (data) => change(() => apiRequest('/api/people/me/photo', 'POST', { data }).then((r) => r.avatar)),
  };
}
