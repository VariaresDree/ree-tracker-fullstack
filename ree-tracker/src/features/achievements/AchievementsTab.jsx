// src/features/achievements/AchievementsTab.jsx
//
// Progress › Achievements (2026-12-24): the road that adds every badge level up, the badges
// closest to being earned, every badge with its level, the learner's records, and the
// readiness certificate. A badge opens (BadgeSheet). Five milestones at
// the foot of Overview before, worked out afresh each time, so one could vanish.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSyncedUserData } from '../../hooks/useSyncedUserData';
import { apiRequest } from '../../services/dbQueries';
import { levelName } from '@ree/shared/rewards';
import { Badge, Button, Card, EmptyState, Grid, KpiTile, Panel, ProgressIndicator, Skeleton } from '../../components/ui';
import { TriangleAlert } from '../../components/ui/icons';
import CredentialsTab from '../profile/CredentialsTab';
import { broughtBy } from '../people/pieces';
import BadgeArt from './BadgeArt';
import BadgeSheet from './BadgeSheet';
import RoadCard from './RoadCard';
import { day, GROUPS, inGroup, leftLine, nextOf, nextUp, shareOf } from './nextUp';

const noOverlay = (value) => ({ value, count: 0 });

function NextCard({ badge }) {
  const name = badge.single ? badge.name : `${badge.name}, ${levelName(badge.id, badge.level + 1)}`;
  const brings = broughtBy(badge.id, badge.level + 1)[0];
  return (
    <Card as={Link} to={badge.to} variant="interactive" padding="sm" className="h-full flex items-center gap-3 min-w-0">
      <BadgeArt badge={badge} level={badge.level + 1} className="size-20 -my-1" />
      <span className="flex-1 min-w-0 flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-textMain">{name}</span>
        {!badge.single && <ProgressIndicator size="sm" value={badge.count} max={nextOf(badge)} ariaLabel={`${Math.round(shareOf(badge) * 100)}% of the way`} />}
        <span className="text-xs text-muted2">{leftLine(badge)}</span>
        {brings && <span className="text-xs text-[var(--accent-text)]">Brings {brings.text}</span>}
      </span>
    </Card>
  );
}

function BadgeTile({ badge, onOpen }) {
  const next = nextOf(badge);
  return (
    <Card as="button" type="button" onClick={onOpen} aria-haspopup="dialog" variant="interactive" padding="sm" className="w-full h-full flex flex-col items-center justify-start text-center gap-1 min-w-0">
      <span className="relative">
        <BadgeArt badge={badge} className="size-28" />
        {badge.isNew && <Badge tone="accent" className="absolute -top-1 -right-3 bg-surface">New</Badge>}
      </span>
      <span className="text-sm font-semibold text-textMain">{badge.name}</span>
      <span className="text-xs font-medium text-textMain">
        {badge.level === 0 ? <span className="text-muted2">Not yet</span> : badge.single ? 'Earned' : levelName(badge.id, badge.level)}
        {badge.earnedAt && <span className="font-normal text-muted2"> · {day(badge.earnedAt)}</span>}
      </span>
      <span className="text-xs text-muted2 text-pretty">{badge.about}</span>
      {!badge.single && next !== null && (
        <span className="w-full mt-auto pt-1.5 flex flex-col gap-1">
          <ProgressIndicator size="sm" value={badge.count} max={next} ariaLabel={`${Math.round(shareOf(badge) * 100)}% of the way`} />
          <span className="text-xs text-muted2 tabular-nums">{badge.count.toLocaleString()} of {next.toLocaleString()} for {levelName(badge.id, badge.level + 1)}</span>
        </span>
      )}
    </Card>
  );
}

export default function AchievementsTab() {
  const { currentUser } = useAuth();
  const { value, status, reload, setServer } = useSyncedUserData({ endpoint: '/api/user/badges', cacheName: 'badges', overlay: noOverlay });
  const data = value?.badges ? value : null;

  // Once the list has come from the server its New marks have been on screen. This copy
  // forgets them, so the next visit doesn't show them again; this one still does.
  const [shown, setShown] = useState([]);
  const [open, setOpen] = useState(null); // a badge's id
  const news = (data?.badges ?? []).filter((b) => b.isNew).map((b) => b.id).join();
  useEffect(() => {
    if (status !== 'ready' || !news) return;
    apiRequest('/api/user/badges/seen', 'POST').then(() => {
      setShown((s) => [...s, ...news.split(',')]);
      setServer((v) => ({ ...v, badges: v.badges.map((b) => ({ ...b, isNew: false })) }));
    }).catch(() => { /* marked again next time */ });
  }, [status, news, setServer]);

  if (!data) {
    if (status === 'loading') return <div role="status" className="flex flex-col gap-4"><span className="sr-only">Loading your badges…</span><Skeleton className="h-28" /><Skeleton className="h-64" /></div>;
    return <EmptyState icon={TriangleAlert} title="Couldn’t load your badges" description={status === 'offline' ? 'They’ll show once you’re back online.' : 'Nothing you’ve earned is lost.'} action={<Button variant="secondary" onClick={reload}>Try again</Button>} />;
  }
  const { levels, records } = data;
  const road = data.badges.find((b) => b.id === 'road'); // not from a server older than 2026-12-26
  const badges = data.badges.filter((b) => b !== road);
  const held = badges.filter((b) => b.level > 0).length;
  const opened = badges.find((b) => b.id === open);

  return (
    <div className="flex flex-col gap-8">
      {road && <RoadCard road={road} />}
      <section aria-labelledby="badges-next" className="flex flex-col gap-3">
        <h2 id="badges-next" className="text-h2 text-textMain">Next up</h2>
        <Grid as="ul" kind="cards" gap="sm">
          {nextUp(badges).map((b) => <li key={b.id}><NextCard badge={b} /></li>)}
        </Grid>
      </section>

      <section aria-labelledby="badges-all" className="flex flex-col gap-5">
        <div>
          <h2 id="badges-all" className="text-h2 text-textMain">Your badges</h2>
          <p className="text-sm text-muted2 mt-1">{held} of {badges.length} earned. Open one to see its levels and what each brings. Most have four: {levels.join(', ')}. A badge stays yours even if a number drops later.</p>
        </div>
        {GROUPS.filter((g) => badges.some((b) => b.group === g.id)).map((g) => (
          <div key={g.id} className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-muted2">{g.label}</h3>
            <Grid as="ul" kind="kpi" gap="sm">
              {inGroup(badges, g.id).map((b) => <li key={b.id}><BadgeTile badge={shown.includes(b.id) ? { ...b, isNew: true } : b} onOpen={() => setOpen(b.id)} /></li>)}
            </Grid>
          </div>
        ))}
      </section>

      <Panel title="Your records">
        <Grid kind="trio" gap="sm">
          <KpiTile compact label="Best run" value={records.run} hint={records.run === 1 ? 'day' : 'days in a row'} />
          <KpiTile compact label="Best day" value={records.day} hint="questions right" />
          <KpiTile compact label="Best mock board" value={records.mock ?? '—'} suffix={records.mock === null ? '' : '%'} hint={records.mock === null ? 'none finished yet' : 'general average'} />
        </Grid>
      </Panel>

      <CredentialsTab currentUser={currentUser} />

      {opened && <BadgeSheet badge={opened} onClose={() => setOpen(null)} />}
    </div>
  );
}
