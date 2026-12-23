// src/features/people/ProfileForm.jsx
//
// Settings › You: what other learners see. The picture saves when it's
// picked; the words have one Save. The bio and school are read from the account
// first, and stay closed when that fails, so blanks can't be saved over them.
import { Suspense, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { DISPLAY_NAME_MAX } from '@ree/shared';
import { BIO_MAX, SCHOOL_MAX } from '@ree/shared/profile';
import { useAuth } from '../../contexts/AuthContext';
import { useReconnectKey } from '../../hooks/useConnection';
import { useStore } from '../../store/useStore';
import { apiRequest, updateUserProfile } from '../../services/dbQueries';
import { noteOwnAvatar } from '../../services/analyticsSync';
import { lazy } from '../../utils/lazyWithRetry';
import Avatar from '../../components/Avatar';
import { Button, FormField, Input, Switch, Textarea } from '../../components/ui';

const PicturePicker = lazy(() => import('./PicturePicker'));
const ProfileCard = lazy(() => import('./ProfileCard'));

const wordsOf = (u) => ({ bio: u?.bio || '', school: u?.school || '', showExam: !!u?.showExam });
const said = (err, what) => (err?.message === '[OFFLINE]' ? `Reconnect to change your ${what}.` : `Couldn’t save your ${what}. Try again.`);

export default function ProfileForm() {
  const { currentUser, updateDisplayName } = useAuth();
  const avatar = useStore((s) => s.stats?.avatar ?? null);
  const examDate = useStore((s) => s.stats?.examDate ?? null);
  const savedName = currentUser?.displayName || '';
  const [name, setName] = useState(savedName);
  const [saved, setSaved] = useState(null); // the account's words, once read
  const [words, setWords] = useState(wordsOf(null));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null); // 'picture' or 'words'
  const [open, setOpen] = useState(null); // 'picker' or 'card'
  const [removedAt, setRemovedAt] = useState(null); // their photo, by an admin

  // Asked again on reconnecting, for as long as it hasn't come: the page may stay open.
  const reconnect = useReconnectKey();
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return undefined;
    let live = true;
    apiRequest('/api/user/profile')
      .then((r) => {
        if (!live) return;
        // A server still on the version before profiles would drop them in silence.
        if (!r?.user || !('bio' in r.user)) { setFailed(true); return; }
        loaded.current = true;
        setFailed(false);
        setSaved(wordsOf(r.user));
        setWords(wordsOf(r.user));
        setRemovedAt(r.user.photoRemovedAt ?? null);
      })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [reconnect]);

  const wanted = name.trim();
  const changes = {
    ...(wanted && wanted !== savedName ? { displayName: wanted } : {}),
    ...(saved ? Object.fromEntries(Object.entries(words).filter(([k, v]) => (typeof v === 'string' ? v.trim() : v) !== saved[k])) : {}),
  };
  const set = (key) => (value) => setWords((w) => ({ ...w, [key]: value }));

  // `send` gives back the picture now on the account.
  const change = async (send) => {
    setBusy('picture');
    try {
      const next = await send();
      const { stats, setStats } = useStore.getState();
      setStats({ ...stats, avatar: next, photoRemoved: false });
      noteOwnAvatar(next);
      setRemovedAt(null);
      setOpen(null);
      toast.success('Picture updated.');
    } catch (err) {
      toast.error(said(err, 'picture'));
    }
    setBusy(null);
  };

  const choose = (next) => {
    if (next === avatar && !removedAt) setOpen(null);
    else change(() => updateUserProfile({ avatar: next }).then(() => next));
  };
  const usePhoto = (data) => change(() => apiRequest('/api/people/me/photo', 'POST', { data }).then((r) => r.avatar));

  const save = async (e) => {
    e.preventDefault();
    setBusy('words');
    try {
      // The server first: it's what others see. A failed write changes neither name.
      const res = await updateUserProfile(changes);
      if (changes.displayName) await updateDisplayName(changes.displayName);
      if (saved) {
        const next = res?.user ? wordsOf(res.user) : { ...words };
        setSaved(next);
        setWords(next);
      }
      toast.success('Profile saved.');
    } catch (err) {
      toast.error(said(err, 'profile'));
    }
    setBusy(null);
  };

  const saving = busy === 'words';
  const left = BIO_MAX - words.bio.length;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={savedName || currentUser?.email} avatar={avatar} className="!w-20 !h-20 !text-3xl" />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setOpen('picker')}>Change picture</Button>
          <Button variant="ghost" onClick={() => setOpen('card')}>See what others see</Button>
        </div>
      </div>

      {removedAt && <p role="status" className="text-sm text-textMain">Your reviewer removed your photo. Pick a picture, or use a different photo.</p>}

      <form onSubmit={save} className="flex flex-col gap-4">
        <FormField label="Display name" hint="Also on your readiness certificate.">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} disabled={saving} autoComplete="name" />
        </FormField>
        {failed && <p role="status" className="text-sm text-danger">Couldn’t load your bio and school. They’ll come once you’re connected.</p>}
        <FormField label="Bio" hint={`${left} character${left === 1 ? '' : 's'} left`}>
          <Textarea rows={3} value={words.bio} onChange={(e) => set('bio')(e.target.value)} maxLength={BIO_MAX} disabled={!saved || saving} placeholder="A line about you, like what you’re reviewing for" />
        </FormField>
        <FormField label="School or review center" hint="Optional.">
          <Input value={words.school} onChange={(e) => set('school')(e.target.value)} maxLength={SCHOOL_MAX} disabled={!saved || saving} autoComplete="organization" />
        </FormField>
        <Switch
          label="Show my exam month"
          hint={examDate ? 'Others see the month and year of your board exam, never the day.' : 'Set your exam date under Exam plan first.'}
          on={saved && !saving ? words.showExam : null}
          onChange={() => { if (saved) set('showExam')(!words.showExam); }}
        />
        {(saving || Object.keys(changes).length > 0) && <Button type="submit" className="self-start" loading={saving} disabled={!!busy || (!wanted && !!savedName)}>Save profile</Button>}
      </form>

      <Suspense fallback={null}>
        {open === 'picker' && <PicturePicker name={savedName || currentUser?.email} current={avatar} busy={busy === 'picture'} onUse={choose} onUsePhoto={usePhoto} onClose={() => setOpen(null)} />}
        {open === 'card' && <ProfileCard uid={currentUser?.uid} name={savedName || 'You'} avatar={avatar} onClose={() => setOpen(null)} />}
      </Suspense>
    </div>
  );
}
