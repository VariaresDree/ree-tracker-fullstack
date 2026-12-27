// src/features/people/ProfileCard.jsx
//
// A learner as others see them, opened from the Leaderboard, a battle room or its
// results, and from Account to check your own. The name and picture come from
// the list, so it opens at once; the words are fetched (GET /api/people/:id).
// `children` are the list's own figures and `place` where they stand in it, beside the picture;
// without a `place` it gives the overall one. `extra` goes last. Your own card ends in
// Customize, always in reach: the body scrolls, and it was cut off at the end of it.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest } from '../../services/dbQueries';
import { Button, Modal, Skeleton } from '../../components/ui';
import ProfileHeader from './ProfileHeader';
import { monthOf } from './pieces';
import { CalendarDays, Flag, GraduationCap, Pencil } from '../../components/ui/icons';

const REASONS = [['picture', 'The picture'], ['name', 'The name'], ['words', 'The bio or school']];

export default function ProfileCard({ uid, name, avatar, frame, eyebrow, onClose, extra, place, children }) {
  const { currentUser, isAdmin } = useAuth();
  const me = currentUser?.uid === uid;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null); // { attempt, card } or { attempt, error }
  const [clearing, setClearing] = useState(null); // null, 'ask' or 'busy'
  const [report, setReport] = useState(null); // null, 'ask', 'busy' or 'sent'

  useEffect(() => {
    let live = true;
    apiRequest(`/api/people/${encodeURIComponent(uid)}`)
      .then((card) => { if (live) setResult({ attempt, card }); })
      .catch(() => { if (live) setResult({ attempt, error: true }); });
    return () => { live = false; };
  }, [uid, attempt]);

  const settled = result?.attempt === attempt ? result : null;
  const card = settled?.card;

  const clearWords = async () => {
    setClearing('busy');
    try {
      await apiRequest(`/api/people/${encodeURIComponent(uid)}/words`, 'DELETE');
      setResult({ attempt, card: { ...card, bio: null, school: null } });
    } catch {
      toast.error('Couldn’t clear it. Try again.');
    }
    setClearing(null);
  };

  const sendReport = async (about) => {
    setReport('busy');
    try {
      await apiRequest(`/api/people/${encodeURIComponent(uid)}/report`, 'POST', { about });
      setReport('sent');
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'Reconnect to send a report.' : 'Couldn’t send your report. Try again.');
      setReport('ask');
    }
  };

  return (
    <Modal
      open onClose={onClose} size="sm" eyebrow={eyebrow} title={me ? `${name} (you)` : name}
      footer={me && (
        <Button as={Link} to="/profile" variant="secondary" className="w-full" onClick={onClose}>
          <Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Customize your profile
        </Button>
      )}
    >
      <div className="flex flex-col gap-5">
        <ProfileHeader uid={uid} name={name} avatar={card ? card.avatar : avatar} look={card} frame={frame} badges={card?.badges}>
          <div className="min-w-0 flex flex-col gap-1.5 text-sm text-textMain">
            {!settled && <div role="status"><span className="sr-only">Loading the profile…</span><Skeleton className="h-4 w-3/4" /></div>}
            {card?.school && (
              <p className="flex items-start gap-2 min-w-0"><GraduationCap size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" /><span className="min-w-0 [overflow-wrap:anywhere]">{card.school}</span></p>
            )}
            {card?.examMonth && (
              <p className="flex items-start gap-2"><CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-muted2" />Board exam in {monthOf(card.examMonth)}</p>
            )}
            {place ?? (card && <p className="text-muted2">{card.rank ? `#${card.rank} overall` : 'No overall place yet'}</p>)}
          </div>
        </ProfileHeader>
        {card?.bio && <p className="text-sm text-textMain text-pretty [overflow-wrap:anywhere]">{card.bio}</p>}
        {settled?.error && (
          <p className="text-sm text-muted2 flex flex-wrap items-center gap-2">
            Couldn’t load the rest of this profile. <Button size="sm" variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
          </p>
        )}
        {children}
        {isAdmin && !me && (card?.bio || card?.school) && (
          clearing ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-textMain">
              Clear them for good?
              <Button size="sm" variant="secondary" tone="danger" onClick={clearWords} loading={clearing === 'busy'} disabled={clearing === 'busy'}>Yes, clear them</Button>
              <Button size="sm" variant="ghost" onClick={() => setClearing(null)} disabled={clearing === 'busy'}>Keep</Button>
            </div>
          ) : <Button size="sm" variant="ghost" tone="danger" className="self-start" onClick={() => setClearing('ask')}>Clear bio and school</Button>
        )}
        {!me && card && (
          report === 'sent' ? <p role="status" className="text-sm text-muted2">Sent. Your reviewer will look at it. The learner isn’t told who sent it.</p>
            : report ? (
              <div role="group" aria-label="What’s wrong with this profile?" className="flex flex-col gap-2">
                <p className="text-sm text-textMain">What’s wrong with this profile?</p>
                <div className="flex flex-wrap gap-2">
                  {REASONS.map(([about, label]) => <Button key={about} size="sm" variant="secondary" disabled={report === 'busy'} onClick={() => sendReport(about)}>{label}</Button>)}
                  <Button size="sm" variant="ghost" disabled={report === 'busy'} onClick={() => setReport(null)}>Cancel</Button>
                </div>
              </div>
            ) : <Button size="sm" variant="ghost" className="self-start text-muted2" onClick={() => setReport('ask')}><Flag size={14} strokeWidth={1.75} aria-hidden="true" /> Report</Button>
        )}
        {extra}
      </div>
    </Modal>
  );
}
