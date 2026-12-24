// src/features/people/ProfilePage.jsx
//
// /profile: your card as others see it, and what to wear on it (Customize). Picks show at once
// and are kept with one Save. The name, bio and school are in Settings › You.
import { Suspense, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ART, BANNERS, FRAMES, startingBanner, TITLES } from '@ree/shared/rewards';
import { useAuth } from '../../contexts/AuthContext';
import { useSyncedUserData } from '../../hooks/useSyncedUserData';
import { updateUserProfile } from '../../services/dbQueries';
import { lazy } from '../../utils/lazyWithRetry';
import { Button, Card, EmptyState, Grid, KpiTile, Page, PageHeader, Skeleton, cn } from '../../components/ui';
import { CalendarDays, GraduationCap, Pencil, TriangleAlert } from '../../components/ui/icons';
import Customize from './Customize';
import FramedAvatar from './FramedAvatar';
import ProfileHeader from './ProfileHeader';
import { isHeld, leftText, monthOf, needText } from './pieces';
import { said, usePicture, wearPicture } from './usePicture';

const PicturePicker = lazy(() => import('./PicturePicker'));
const noOverlay = (value) => ({ value, count: 0 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pieceOf = (kind, id) => ({ frame: FRAMES, banner: BANNERS, title: TITLES, avatar: ART }[kind]?.find((p) => p.id === (kind === 'avatar' ? id?.replace(/^art:/, '') : id)));

export default function ProfilePage() {
  const { currentUser } = useAuth();
  const { value: card, status, reload, setServer, trackWrite } = useSyncedUserData({ endpoint: `/api/people/${encodeURIComponent(currentUser?.uid)}`, cacheName: 'myProfile', overlay: noOverlay });
  const { value: earned, status: earnedStatus, reload: reloadEarned } = useSyncedUserData({ endpoint: '/api/user/badges', cacheName: 'badges', overlay: noOverlay });
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const picture = usePicture((avatar) => {
    setServer((c) => ({ ...c, avatar }));
    setDraft((d) => ({ ...d, avatar }));
    setPicking(false);
  }, trackWrite);
  const customizeRef = useRef(null);

  if (!card || !earned?.badges) {
    const failed = [!card && status, !earned && earnedStatus].find((s) => s && s !== 'loading');
    return (
      <Page>
        <PageHeader title="Your profile" />
        {failed
          ? <EmptyState icon={TriangleAlert} title="Couldn’t load your profile" description={failed === 'offline' ? 'It’ll show once you’re back online.' : 'Nothing on it is lost.'} action={<Button variant="secondary" onClick={() => { reload(); reloadEarned(); }}>Try again</Button>} />
          : <div role="status" className="flex flex-col gap-4"><span className="sr-only">Loading your profile…</span><Skeleton className="h-56" /><Skeleton className="h-64" /></div>}
      </Page>
    );
  }

  const { badges, records } = earned;
  const name = card.displayName; // as others see it, never the email
  const saved = { avatar: card.avatar, frame: card.frame ?? null, banner: card.banner ?? startingBanner(currentUser.uid), title: card.title ?? TITLES[0].id, shownBadges: (card.badges ?? []).map((b) => b.id) };
  const picks = { ...saved, ...draft };
  const changes = Object.fromEntries(Object.entries(picks).filter(([k, v]) => !same(v, saved[k])));
  const changed = Object.keys(changes).length > 0;
  const waiting = Object.entries(changes).map(([kind, id]) => pieceOf(kind, id)).find((p) => p && !isHeld(p, badges));
  const onDisplay = picks.shownBadges.map((id) => badges.find((b) => b.id === id)).filter((b) => b?.level > 0);

  // The bar goes with its buttons, so the keyboard is put back on the choices.
  const settle = () => { setDraft({}); customizeRef.current?.focus({ preventScroll: true }); };
  const takePicture = (avatar) => { if (avatar === card.avatar) { setDraft((d) => ({ ...d, avatar })); setPicking(false); } else picture.choose(avatar); };
  const save = async () => {
    setSaving(true);
    try {
      await trackWrite(() => updateUserProfile(changes));
      if ('avatar' in changes) wearPicture(changes.avatar);
      const { avatar, frame, banner, title } = picks;
      setServer((c) => ({ ...c, avatar, frame, banner, title, badges: onDisplay.map(({ id, name: label, level, single }) => ({ id, name: label, level, single: !!single })) }));
      settle();
      toast.success('Profile saved.');
    } catch (err) {
      // The badges here were out of date (deleted on another device).
      if (err?.status === 403) { toast.error('You haven’t earned that yet.'); reloadEarned(); }
      else toast.error(said(err, 'profile'));
    }
    setSaving(false);
  };

  return (
    <Page>
      <PageHeader title="Your profile" subtitle="What others see when they open your name." actions={<Button as={Link} to="/account#profile" variant="secondary"><Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Name, bio and school</Button>} />
      <Grid kind="split" gap="lg">
        <div className="flex flex-col gap-4 min-w-0 self-start @4xl:sticky @4xl:top-[var(--sticky-top,0.75rem)]">
          <Card padding="sm">
            <ProfileHeader name={name} heading={<h2 className="text-h3 text-textMain [overflow-wrap:anywhere]">{name}</h2>} avatar={picks.avatar} look={picks} badges={onDisplay}>
              {card.school && <p className="flex items-start gap-2 text-sm text-textMain"><GraduationCap size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /><span className="min-w-0 [overflow-wrap:anywhere]">{card.school}</span></p>}
              {card.examMonth && <p className="flex items-start gap-2 text-sm text-textMain"><CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" />Board exam in {monthOf(card.examMonth)}</p>}
              <p className="text-sm text-muted2">{card.rank ? `#${card.rank} overall` : 'No overall place yet'}</p>
            </ProfileHeader>
            {card.bio && <p className="px-1 pt-3 text-sm text-textMain text-pretty [overflow-wrap:anywhere]">{card.bio}</p>}
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <KpiTile compact label="Best run" value={records.run} hint={records.run === 1 ? 'day' : 'days in a row'} />
            <KpiTile compact label="Best day" value={records.day} hint="questions right" />
          </div>
          <p className="text-xs text-muted2">Only you see your records.</p>
        </div>
        <section aria-labelledby="customize" className="@4xl:col-span-2 min-w-0 flex flex-col gap-4">
          <h2 id="customize" ref={customizeRef} tabIndex={-1} className="text-h2 text-textMain outline-hidden">Customize</h2>
          <Customize name={name} picks={picks} badges={badges} onPick={(p) => setDraft((d) => ({ ...d, ...p }))} onMorePictures={() => setPicking(true)} />
        </section>
      </Grid>

      {/* Always here, so its words are read out when they appear. */}
      <div className={changed ? 'sticky z-20 bottom-[calc(var(--bottom-bar-h,0px)+var(--fab-space,0px)+0.5rem)] flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 bg-surface border border-border2 rounded-[var(--radius-lg)] shadow-lg' : 'sr-only'}>
        {changed && <FramedAvatar name={name} avatar={picks.avatar} frame={picks.frame} className="size-16 -my-1" />}
        <p role="status" className={cn('flex-1 text-sm text-textMain', waiting ? 'min-w-40' : 'min-w-20')}>
          {changed && (waiting ? [`Needs ${needText(waiting.needs, badges)}`, leftText(waiting.needs, badges)].filter(Boolean).map((x) => `${x}.`).join(' ') : 'Not saved yet.')}
        </p>
        {changed && (
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" disabled={saving} onClick={settle}>Undo</Button>
            {waiting
              ? <Button size="sm" variant="secondary" as={Link} to={badges.find((b) => b.id === waiting.needs.badge)?.to ?? '/progress?tab=achievements'}>Earn it</Button>
              : <Button size="sm" onClick={save} loading={saving} disabled={saving}>Save</Button>}
          </div>
        )}
      </div>

      {picking && <Suspense fallback={null}><PicturePicker name={name} current={card.avatar} busy={picture.busy} onUse={takePicture} onUsePhoto={picture.usePhoto} onClose={() => setPicking(false)} /></Suspense>}
    </Page>
  );
}
