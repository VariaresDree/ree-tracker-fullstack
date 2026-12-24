// src/features/admin/learners/LearnersPanel.jsx
//
// Admin › Learners: who answered something this week, who has gone quiet and
// who never started, and how each one's answers split across the board's
// subjects. Notifications reach only those who turned them on, so from here the
// names can be copied, and a message with the app's link shared to a group chat.
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { apiRequest } from '../../../services/dbQueries';
import { Button, Card, DataTable, EmptyState, FormField, Grid, KpiTile, SectionHeader, SegmentedControl, Select, Skeleton, StatusPill } from '../../../components/ui';
import { Copy, Share2 } from '../../../components/ui/icons';
import { APP_URL, canShare, shareText } from '../../../utils/shareText';
import useTabParam from '../../../hooks/useTabParam';
import ProfileCard from '../../people/ProfileCard';
import Balance from './Balance';
import GiveBadges from './GiveBadges';
import { classSplit, groupOf, lastLine, QUIET_DAYS, rightOf, splitOf } from './learnerGroups';

const GROUPS = [['all', 'All'], ['active', 'Active'], ['quiet', 'Quiet'], ['new', 'New']];
const EMPTY = { quiet: 'No one has gone quiet.', new: 'Every learner has answered something.', active: 'No one has answered anything in the last 7 days.', all: 'No learners yet.' };
const MESSAGE = `Review time! Ten minutes on REE.ai today keeps your answers fresh.\n${APP_URL}`;

// A phone has no column headings to tap, so it sorts from here. Each starts with the end
// worth looking at: the latest, the most, the least EE.
const SORTS = [
  { value: 'last', label: 'Last answered', dir: 'desc' },
  { value: 'week', label: 'Answers this week', dir: 'desc' },
  { value: 'ee', label: 'Least EE', dir: 'asc' },
  { value: 'exams', label: 'Sets taken', dir: 'desc' },
  { value: 'right', label: 'Share right', dir: 'asc' },
  { value: 'displayName', label: 'Name', dir: 'asc' },
];

const columns = (now, onOpen) => [
  { key: 'displayName', label: 'Learner', sortable: true, render: (l) => <Name learner={l} onOpen={onOpen} /> },
  { key: 'last', label: 'Last answered', sortable: true, sortAccessor: (l) => (l.lastAnsweredAt ? new Date(l.lastAnsweredAt).getTime() : 0), render: (l) => lastLine(l, now) },
  { key: 'week', label: '7 days', align: 'right', sortable: true },
  { key: 'answers', label: 'Answers', align: 'right', sortable: true, render: (l) => l.answers.toLocaleString() },
  { key: 'right', label: 'Right', align: 'right', sortable: true, sortAccessor: rightOf, render: (l) => (l.answers ? `${rightOf(l)}%` : '—') },
  { key: 'ee', label: 'Balance', sortable: true, sortAccessor: (l) => splitOf(l)?.EE ?? null, render: (l) => <Balance learner={l} /> },
  { key: 'exams', label: 'Sets', align: 'right', sortable: true },
  { key: 'notifications', label: 'Alerts', render: (l) => <StatusPill tone={l.notifications ? 'success' : 'neutral'}>{l.notifications ? 'On' : 'Off'}</StatusPill> },
];

function Name({ learner, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen(learner)} className="min-h-11 @3xl:min-h-0 max-w-full text-left text-sm font-medium text-textMain [overflow-wrap:anywhere] underline decoration-border2 underline-offset-4 hover:decoration-current">
      {learner.displayName}
    </button>
  );
}

const plural = (n, one) => `${n.toLocaleString()} ${n === 1 ? one : `${one}s`}`;

function PhoneRow({ learner: l, now, onOpen }) {
  return (
    <div className="flex flex-col gap-1.5 -my-1">
      <div className="flex items-center justify-between gap-3">
        <Name learner={l} onOpen={onOpen} />
        <span className="shrink-0 text-xs text-muted2">{lastLine(l, now)}</span>
      </div>
      {l.answers > 0 && (
        <>
          <p className="text-xs text-textMain tabular-nums">{l.week.toLocaleString()} this week · {plural(l.answers, 'answer')}, {rightOf(l)}% right · {plural(l.exams, 'set')}</p>
          <Balance learner={l} />
        </>
      )}
    </div>
  );
}

export default function LearnersPanel() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState('');
  const [nonce, setNonce] = useState(0);
  const [group, setGroup] = useTabParam(GROUPS.map(([id]) => id), 'all', 'show');
  const [sort, setSort] = useState('last');
  const [open, setOpen] = useState(null);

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
  const cols = useMemo(() => columns(now, setOpen), [now]);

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
      <Card padding="md">
      <div className="@container flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl label="Show learners" size="sm" value={group} onChange={setGroup} options={GROUPS.map(([value, label]) => ({ value, label: `${label} · ${by[value].length}` }))} />
          {rows.length > 0 && (
            <div className="flex items-end gap-3 @max-3xl:w-full">
              <FormField label="Sort by" className="@3xl:hidden flex-1 min-w-0">
                <Select value={sort} onChange={(e) => setSort(e.target.value)}>
                  {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </Select>
              </FormField>
              <Button size="sm" variant="secondary" onClick={copyNames} className="@max-3xl:min-h-11">
                <Copy size={14} strokeWidth={1.75} aria-hidden="true" /> Copy names
              </Button>
            </div>
          )}
        </div>
        <DataTable
          key={`${group}-${sort}`} columns={cols} rows={rows} rowKey={(l) => l.userId} emptyMessage={EMPTY[group]}
          initialSort={{ key: sort, dir: SORTS.find((o) => o.value === sort).dir }}
          phoneRow={(l) => <PhoneRow learner={l} now={now} onOpen={setOpen} />}
        />
      </div>
      </Card>
      {open && <ProfileCard uid={open.userId} name={open.displayName} eyebrow={`Last answered: ${lastLine(open, now).toLowerCase()}`} onClose={() => setOpen(null)} extra={<GiveBadges uid={open.userId} />} />}
    </div>
  );
}
