// src/features/admin/learners/LearnersPanel.jsx
//
// Admin › Learners: who answered something this week, who has gone quiet and
// who never started, and how each one's answers split across the board's
// subjects. Notifications reach only those who turned them on, so from here the
// names can be copied, and a message with the app's link shared to a group chat.
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../../services/dbQueries';
import { Button, Card, DataTable, EmptyState, Grid, KpiTile, SectionHeader, SegmentedControl, Skeleton, StatusPill } from '../../../components/ui';
import { Copy, Share2 } from '../../../components/ui/icons';
import { APP_URL, canShare, shareText } from '../../../utils/shareText';
import { classSplit, groupOf, lastLine, QUIET_DAYS, splitLine } from './learnerGroups';

const GROUPS = [['quiet', 'Quiet'], ['new', 'New'], ['active', 'Active'], ['all', 'All']];
const EMPTY = { quiet: 'No one has gone quiet.', new: 'Every learner has answered something.', active: 'No one has answered anything in the last 7 days.', all: 'No learners yet.' };
const MESSAGE = `Review time! Ten minutes on REE.ai today keeps your answers fresh.\n${APP_URL}`;

const columns = (now) => [
  { key: 'displayName', label: 'Learner', sortable: true, wrap: true, render: (l) => <span className="font-medium break-words">{l.displayName}</span> },
  { key: 'last', label: 'Last answered', sortable: true, sortAccessor: (l) => (l.lastAnsweredAt ? new Date(l.lastAnsweredAt).getTime() : 0), render: (l) => lastLine(l, now) },
  { key: 'week', label: '7 days', align: 'right', sortable: true },
  { key: 'answers', label: 'Answers', align: 'right', sortable: true, render: (l) => l.answers.toLocaleString() },
  { key: 'pct', label: 'Right', align: 'right', sortable: true, sortAccessor: (l) => (l.answers ? l.right / l.answers : null), render: (l) => (l.answers ? `${Math.round((l.right / l.answers) * 100)}%` : '—') },
  { key: 'split', label: 'Math · ESAS · EE %', align: 'right', render: splitLine },
  { key: 'exams', label: 'Exams', align: 'right', sortable: true },
  { key: 'notifications', label: 'Alerts', render: (l) => <StatusPill tone={l.notifications ? 'success' : 'neutral'}>{l.notifications ? 'On' : 'Off'}</StatusPill> },
];

export default function LearnersPanel() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState('');
  const [nonce, setNonce] = useState(0);
  const [group, setGroup] = useState('quiet');

  useEffect(() => {
    let live = true;
    apiRequest('/api/admin/learners', 'GET', null, { timeoutMs: 60_000 })
      .then((res) => { if (live) { setData(res); setFailed(''); } })
      .catch((err) => { if (live) setFailed(err.message || 'Could not load the learners.'); });
    return () => { live = false; };
  }, [nonce]);

  const now = data ? new Date(data.asOf).getTime() : 0;
  const by = useMemo(() => {
    const out = { quiet: [], new: [], active: [], all: data?.learners || [] };
    for (const l of out.all) out[groupOf(l, now)].push(l);
    return out;
  }, [data, now]);
  const cols = useMemo(() => columns(now), [now]);

  if (failed && !data) return <EmptyState title="Couldn’t load the learners" description={failed} action={<Button variant="secondary" onClick={() => setNonce((n) => n + 1)}>Try again</Button>} />;
  if (!data) return <div className="flex flex-col gap-3"><Skeleton className="h-10 w-1/3" /><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;

  const rows = by[group];
  const split = classSplit(by.all);
  const alerts = by.all.filter((l) => l.notifications).length;
  const copyNames = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((l) => l.displayName).join('\n'));
      toast.success(`${rows.length} ${rows.length === 1 ? 'name' : 'names'} copied.`);
    } catch {
      toast.error('Couldn’t copy. Select the names in the list instead.');
    }
  };
  const share = async () => {
    const done = await shareText({ title: 'REE.ai', text: MESSAGE });
    if (done === 'copied') toast.success('Message copied. Paste it in your group chat.');
    if (done === 'failed') toast.error(`Couldn’t copy. The link is ${APP_URL}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title="Learners"
        description={`Who is studying and who has gone quiet. Quiet means no answer in ${QUIET_DAYS} days or more. New-exam alerts reach ${alerts} of ${by.all.length}: the rest need a message from you.`}
        actions={(
          <Button variant="secondary" onClick={share}>
            {canShare() ? <Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> : <Copy size={16} strokeWidth={1.75} aria-hidden="true" />} {canShare() ? 'Share a reminder' : 'Copy a reminder'}
          </Button>
        )}
      />
      <Grid kind="kpi" gap="sm">
        <KpiTile compact label="Active this week" value={by.active.length} suffix={`/ ${by.all.length}`} />
        <KpiTile compact label="Gone quiet" value={by.quiet.length} />
        <KpiTile compact label="Not started" value={by.new.length} />
        <KpiTile compact label="EE share of answers" value={split ? split.EE : '—'} suffix={split ? '%' : ''} hint="45% of the board" />
      </Grid>
      {/* An API from before 2026-12-22 doesn't send it. */}
      {data.lessons && (
        <p className="text-sm text-muted2">
          Lessons, last {data.lessons.days} days: {data.lessons.learners === 0 ? 'no one has ticked a subtopic yet.' : `${data.lessons.learners} ${data.lessons.learners === 1 ? 'learner' : 'learners'} ticked ${data.lessons.subtopics} ${data.lessons.subtopics === 1 ? 'subtopic' : 'subtopics'} as read.`}
        </p>
      )}
      <Card padding="md" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl label="Show learners" size="sm" value={group} onChange={setGroup} options={GROUPS.map(([value, label]) => ({ value, label: `${label} · ${by[value].length}` }))} />
          {rows.length > 0 && (
            <Button size="sm" variant="secondary" onClick={copyNames}>
              <Copy size={14} strokeWidth={1.75} aria-hidden="true" /> Copy names
            </Button>
          )}
        </div>
        <DataTable key={group} columns={cols} rows={rows} rowKey={(l) => l.userId} emptyMessage={EMPTY[group]} />
      </Card>
    </div>
  );
}
