// A new badge, on a results screen: what it is, and what it brings, ready to wear. Never over a
// question. The request waits for the session's answers to be saved (services/answerSaves),
// since badges are counted from them. More than three at once (a first visit) is one line and
// a link, and the New marks wait for Achievements.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { levelName } from '@ree/shared/rewards';
import { useAuth } from '../../contexts/AuthContext';
import { keepSynced } from '../../hooks/useSyncedUserData';
import { apiRequest, updateUserProfile } from '../../services/dbQueries';
import { Button, Card } from '../../components/ui';
import { unlocks } from '../people/pieces';
import { said } from '../people/usePicture';
import BadgeArt from './BadgeArt';

const MOST = 3;

function NewBadge({ badge }) {
  const [state, setState] = useState('new'); // 'new', 'busy' or 'worn'
  const brings = unlocks(badge);
  // A picture replaces their own photo for good, so it is tried on and saved on the profile page.
  const byHand = !!brings?.change.avatar;
  const wear = async () => {
    setState('busy');
    try {
      await updateUserProfile(brings.change);
      setState('worn');
    } catch (err) {
      toast.error(said(err, 'profile'));
      setState('new');
    }
  };
  return (
    <li className="flex items-center gap-4">
      <BadgeArt badge={badge} className="size-20" />
      <div className="flex-1 min-w-0 flex flex-col items-start sm:flex-row sm:items-center gap-2">
        <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-textMain">{badge.name}{!badge.single && `, ${levelName(badge.id, badge.level)}`}</p>
        <p className="text-sm text-muted2">{brings ? `Unlocks ${brings.text}.` : `${badge.about}.`}</p>
        </div>
      {brings && (byHand || state === 'worn'
        ? <Button size="sm" variant={byHand ? 'secondary' : 'ghost'} as={Link} to="/profile">{byHand ? 'Try it on' : 'On your profile. See it'}</Button>
        : <Button size="sm" variant="secondary" onClick={wear} loading={state === 'busy'} disabled={state === 'busy'}>Use it now</Button>)}
      </div>
    </li>
  );
}

export default function NewBadgeCard() {
  const uid = useAuth().currentUser?.uid;
  const [fresh, setFresh] = useState([]);
  useEffect(() => {
    let live = true;
    apiRequest('/api/user/badges').then((r) => {
      const news = (r?.badges ?? []).filter((b) => b.isNew);
      if (!live || !r?.badges) return;
      // Today's card reads the kept copy: it mustn't announce these a second time.
      const told = news.length <= MOST;
      keepSynced(uid, 'badges', told ? { ...r, badges: r.badges.map((b) => ({ ...b, isNew: false })) } : r);
      if (news.length === 0) return;
      setFresh(news);
      if (told) apiRequest('/api/user/badges/seen', 'POST').catch(() => { /* marked again next time */ });
    }).catch(() => { /* offline: Achievements has them later */ });
    return () => { live = false; };
  }, [uid]);

  const title = fresh.length === 1 ? 'New badge' : `${fresh.length} new badges`;
  return (
    <>
      {/* Always here, so it is read out when it fills. */}
      <p role="status" className="sr-only">{fresh.length > 0 && `${title}: ${fresh.map((b) => b.name).join(', ')}`}</p>
      {fresh.length > 0 && (
        <Card as="section" padding="md" aria-labelledby="new-badges" className="flex flex-col gap-3">
          <h2 id="new-badges" className="text-h3 text-textMain">{title}</h2>
          {fresh.length <= MOST ? <ul className="flex flex-col gap-3">{fresh.map((b) => <NewBadge key={b.id} badge={b} />)}</ul> : (
            <>
              <div className="flex flex-wrap gap-2">{fresh.map((b) => <BadgeArt key={b.id} badge={b} className="size-16" />)}</div>
              <Button size="sm" variant="secondary" as={Link} to="/progress?tab=achievements" className="self-start">See them</Button>
            </>
          )}
        </Card>
      )}
    </>
  );
}
