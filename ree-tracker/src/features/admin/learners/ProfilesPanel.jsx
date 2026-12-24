// src/features/admin/learners/ProfilesPanel.jsx
//
// Admin › Learners › Profiles: every photo a learner posted, newest first, with
// reported profiles at the top. Photos show at once with no approval; this is
// where one is taken down afterwards. Who reported a profile isn't shown.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import Avatar from '../../../components/Avatar';
import { apiRequest } from '../../../services/dbQueries';
import { Button, Panel, SectionHeader, Skeleton } from '../../../components/ui';

const REASON = { picture: 'picture', name: 'name', words: 'bio or school' };
const day = (iso) => new Date(iso).toLocaleDateString('en-US', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' });
const reportLine = (p) => `Reported ${p.count === 1 ? 'once' : `${p.count} times`}: ${Object.entries(p.reports).sort((a, b) => b[1] - a[1]).map(([about, n]) => `${REASON[about]} ${n}`).join(', ')}`;

// The profile once reports about one thing are settled, or null with nothing left to check.
function settled(p, about, change) {
  const reports = Object.fromEntries(Object.entries(p.reports).filter(([k]) => about !== 'all' && k !== about));
  const left = { ...p, ...change, reports, count: Object.values(reports).reduce((a, b) => a + b, 0) };
  return left.postedAt || left.count > 0 ? left : null;
}

const ACTIONS = {
  photo: { path: (p) => `photo/${p.avatar?.slice('photo:'.length)}`, ask: 'Remove this photo? The learner is told, and their initial shows instead.', yes: 'Yes, remove it', done: 'Photo removed.', after: (p) => settled(p, 'picture', { postedAt: null, avatar: null }) },
  words: { path: () => 'words', ask: 'Clear the bio and school for good?', yes: 'Yes, clear them', done: 'Bio and school cleared.', after: (p) => settled(p, 'words', { bio: null, school: null }) },
  keep: { path: () => 'reports', done: 'Kept. Its reports are settled.', after: (p) => settled(p, 'all', {}) },
};

function Row({ profile: p, onDone }) {
  const [asking, setAsking] = useState(null);
  const [busy, setBusy] = useState(false);
  const act = async (kind) => {
    const a = ACTIONS[kind];
    setBusy(true);
    try {
      await apiRequest(`/api/people/${encodeURIComponent(p.uid)}/${a.path(p)}`, 'DELETE');
      toast.success(a.done);
      onDone(p.uid, a.after(p));
    } catch (err) {
      toast.error(err?.status === 409 ? err.message : 'That didn’t go through. Try again.');
      setBusy(false);
      return;
    }
    setBusy(false);
    setAsking(null);
  };
  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-4 py-4 border-b border-border/60 last:border-b-0">
      <div className="flex items-start gap-4 min-w-0 flex-1">
        <Avatar name={p.displayName} avatar={p.avatar} className="!w-16 !h-16 !text-2xl" />
        <div className="min-w-0 flex flex-col gap-0.5 text-sm">
          <span className="font-semibold text-textMain [overflow-wrap:anywhere]">{p.displayName}</span>
          {p.count > 0 && <span className="text-danger">{reportLine(p)}</span>}
          {p.bio && <span className="text-textMain [overflow-wrap:anywhere]">{p.bio}</span>}
          {p.school && <span className="text-muted2 [overflow-wrap:anywhere]">{p.school}</span>}
          {p.postedAt && <span className="text-xs text-muted2">Photo posted {day(p.postedAt)}</span>}
        </div>
      </div>
      {asking ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-textMain sm:max-w-xs">
          <span className="w-full">{ACTIONS[asking].ask}</span>
          <Button size="sm" variant="danger" loading={busy} disabled={busy} onClick={() => act(asking)}>{ACTIONS[asking].yes}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsking(null)}>Cancel</Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {p.postedAt && <Button size="sm" variant="secondary" aria-label={`Remove photo: ${p.displayName}`} disabled={busy} onClick={() => setAsking('photo')}>Remove photo</Button>}
          {(p.bio || p.school) && <Button size="sm" variant="secondary" aria-label={`Clear bio and school: ${p.displayName}`} disabled={busy} onClick={() => setAsking('words')}>Clear bio and school</Button>}
          {p.count > 0 && <Button size="sm" variant="ghost" aria-label={`Keep: ${p.displayName}`} disabled={busy} onClick={() => act('keep')}>Keep</Button>}
        </div>
      )}
    </li>
  );
}

export default function ProfilesPanel() {
  const [items, setItems] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    apiRequest('/api/people/photos')
      .then((r) => { if (live) { setItems(r?.items || []); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [attempt]);
  const onDone = (uid, left) => setItems((all) => all.flatMap((p) => (p.uid !== uid ? [p] : left ? [left] : [])));

  return (
    <div className="flex flex-col gap-4">
      <SectionHeader title="Profiles" description="Learners’ photos show as soon as they’re posted. Take one down here." />
      <Panel>
        {failed && !items ? (
          <div className="flex flex-wrap items-center gap-3"><p className="text-sm text-muted2">Couldn’t load the profiles.</p><Button size="sm" variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button></div>
        ) : !items ? (
          <Skeleton className="h-16" />
        ) : items.length === 0 ? (
          <p className="text-sm text-textMain">No photos posted, and nothing reported.</p>
        ) : (
          <ul className="flex flex-col">{items.map((p) => <Row key={p.uid} profile={p} onDone={onDone} />)}</ul>
        )}
      </Panel>
    </div>
  );
}
