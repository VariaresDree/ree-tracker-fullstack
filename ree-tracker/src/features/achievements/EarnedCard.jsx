// Today: badges earned and not yet seen, and a look to wear with them. Badges are counted when
// someone asks, so 19 learners had earned some and never been told (2026-12-26). It asks at
// most twice a day, and goes once Achievements has been opened or it is closed, on any device.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useSyncedUserData } from '../../hooks/useSyncedUserData';
import { useStore } from '../../store/useStore';
import { apiRequest, updateUserProfile } from '../../services/dbQueries';
import { Button, Card } from '../../components/ui';
import { X } from '../../components/ui/icons';
import ProfileHeader from '../people/ProfileHeader';
import { suggestedLook } from '../people/pieces';
import { said } from '../people/usePicture';
import BadgeArt from './BadgeArt';

const HALF_DAY_MS = 12 * 60 * 60 * 1000;
const noOverlay = (value) => ({ value, count: 0 });
const SHOWN = 5;

export default function EarnedCard() {
  const { currentUser } = useAuth();
  const avatar = useStore((s) => s.stats?.avatar);
  const { value, setServer } = useSyncedUserData({ endpoint: '/api/user/badges', cacheName: 'badges', overlay: noOverlay, fetchIfOlderThanMs: HALF_DAY_MS });
  const [state, setState] = useState('new'); // 'new', 'busy' or 'worn'
  const [look, setLook] = useState(null); // what was put on

  const badges = value?.badges ?? [];
  const news = badges.filter((b) => b.isNew && b.id !== 'road').sort((a, b) => b.level - a.level);
  if (news.length === 0) return null;

  // Without `wearing` (a server from before this) nothing is offered: it could replace a pick.
  const offer = value.wearing ? suggestedLook(badges, value.wearing) : {};
  const shown = look ?? { ...value.wearing, ...offer };
  const name = currentUser?.displayName || 'You'; // never the email

  const wear = async () => {
    setState('busy');
    try {
      // Asked again first: this copy may be from before a pick made on another device.
      const now = await apiRequest('/api/user/badges');
      const change = now?.wearing ? suggestedLook(now.badges, now.wearing) : {};
      if (Object.keys(change).length > 0) await updateUserProfile(change);
      const wearing = { ...now?.wearing, ...change };
      setLook(wearing);
      setServer((v) => ({ ...v, wearing }));
      setState('worn');
    } catch (err) {
      toast.error(said(err, 'profile'));
      setState('new');
    }
  };
  const close = () => {
    setServer((v) => ({ ...v, badges: v.badges.map((b) => ({ ...b, isNew: false })) }));
    apiRequest('/api/user/badges/seen', 'POST').catch(() => { /* asked again next time */ });
  };

  return (
    <Card as="section" padding="md" aria-labelledby="earned" className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <h2 id="earned" className="text-h3 text-textMain">You’ve earned {news.length === 1 ? `a badge: ${news[0].name}` : `${news.length} badges`}</h2>
          <p className="text-sm text-muted2">For what you’ve already done.</p>
        </div>
        <Button size="sm" variant="ghost" onClick={close} aria-label="Close" className="shrink-0 -mt-1 -mr-2"><X size={16} strokeWidth={2} aria-hidden="true" /></Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-center">
        <div className="min-w-0 flex flex-col gap-4">
          <ul aria-label="New badges" className="flex flex-wrap items-center gap-2">
            {news.slice(0, SHOWN).map((b) => <li key={b.id}><BadgeArt badge={b} className="size-14" /><span className="sr-only">{b.name}</span></li>)}
            {news.length > SHOWN && <li className="text-sm text-muted2">and {news.length - SHOWN} more</li>}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            {state === 'worn' ? <Button as={Link} to="/profile" size="sm" variant="secondary">Change it</Button>
              : Object.keys(offer).length > 0 && <Button size="sm" variant="secondary" onClick={wear} loading={state === 'busy'} disabled={state === 'busy'}>Wear this look</Button>}
            <Button as={Link} to="/progress?tab=achievements" size="sm" variant="ghost">See your badges</Button>
          </div>
          <p role="status" className={state === 'worn' ? 'text-sm text-success' : 'sr-only'}>{state === 'worn' && 'It’s on your profile, and others see it.'}</p>
        </div>
        {value.wearing && <ProfileHeader uid={currentUser?.uid} name={name} heading={<p className="text-sm font-semibold text-textMain [overflow-wrap:anywhere]">{name}</p>} avatar={avatar} look={shown} />}
      </div>
    </Card>
  );
}
