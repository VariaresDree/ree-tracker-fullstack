// src/features/admin/learners/BadgesPanel.jsx
//
// Admin › Learners › Badges: how many learners hold each badge and how far up it they are.
// The ones nobody holds come first, since those may ask too much.
import { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/dbQueries';
import { Button, EmptyState, Panel, SectionHeader, Skeleton } from '../../../components/ui';
import { levelName } from '@ree/shared/rewards';
import BadgeArt from '../../achievements/BadgeArt';

const people = (n) => `${n} ${n === 1 ? 'learner' : 'learners'}`;

function Row({ badge: b }) {
  const top = b.reached.findLastIndex((n) => n > 0) + 1;
  return (
    <li className="flex items-center gap-3 py-2">
      <BadgeArt badge={{ id: b.id, level: top }} className="size-12" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-textMain">{b.name}</p>
        <p className="text-xs text-muted2">{b.about}{!b.single && top === 0 && `. The first level asks for ${b.needs[0]}`}</p>
      </div>
      <p className="shrink-0 text-right text-sm text-textMain tabular-nums">
        {people(b.reached[0])}
        {top > 1 && <span className="block text-xs text-muted2">{b.reached.slice(1, top).map((n, i) => `${n} reached ${levelName(b.id, i + 2)}`).join(', ')}</span>}
      </p>
    </li>
  );
}

export default function BadgesPanel() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    apiRequest('/api/admin/badges')
      .then((r) => { if (live) { setData(r); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [nonce]);

  if (failed && !data) return <EmptyState title="Couldn’t load the badges" action={<Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>Try again</Button>} />;
  if (!data) return <div role="status"><span className="sr-only">Loading the badges…</span><Skeleton className="h-64" /></div>;
  const earned = data.badges.filter((b) => !b.given);
  const lists = [
    ['Nobody yet', earned.filter((b) => b.reached[0] === 0)],
    ['Held', earned.filter((b) => b.reached[0] > 0).sort((a, b) => a.reached[0] - b.reached[0])],
    ['Given by you', data.badges.filter((b) => b.given)],
  ].filter(([, list]) => list.length > 0);
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader title="Badges" description={`${data.holders} of ${people(data.learners)} ${data.holders === 1 ? 'holds' : 'hold'} at least one badge. A badge is counted once its learner finishes a session or opens Achievements, so these numbers start low.`} />
      {lists.map(([title, list]) => <Panel key={title} title={title}><ul className="flex flex-col divide-y divide-border">{list.map((b) => <Row key={b.id} badge={b} />)}</ul></Panel>)}
    </div>
  );
}
