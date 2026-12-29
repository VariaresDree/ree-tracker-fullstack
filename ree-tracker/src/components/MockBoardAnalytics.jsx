// src/components/MockBoardAnalytics.jsx
import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, Cell,
} from 'recharts';
import { fetchMockHistory, hideExamSession, unhideExamSession } from '../services/dbQueries';
import { forgetAssignedExams } from '../features/assigned-exams/assignedExamsApi';
import { cachedMockHistory, rememberMockHistory } from '../services/mockHistoryCache';
import { labelText, setLabel } from '../features/assigned-exams/setLabel';
import { changeWords, sittingChange } from '../features/exams/sittingDelta';
import { purgeSimulationLedger, dropLegacyLedger } from '../services/simulationLedger';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { isPassingVerdict, VERDICT, GENERAL_AVERAGE } from '@ree/shared';
import { sittingKindLabel } from '../features/board-simulator/profiles';
import { SkeletonChart } from './SkeletonLoaders';
import { Panel, DataTable, StatusPill, Button, Modal, EmptyState, Grid, KpiTile, Skeleton } from './ui';
import { BarChart3, History, RefreshCw, Trash2, ShieldAlert, CloudOff, ScanLine } from './ui/icons';
import OutsideScoresPanel from '../features/exams/OutsideScoresPanel';

// Mock history is SERVER-authoritative (GET /api/analytics/deep/mock-history):
// every Board Simulator and battle sitting, graded on the server from its own
// recorded attempts. It used to live in a device-local IndexedDB ledger —
// per-device, lost with a cleared browser — which is now emptied once the
// server copy has loaded.
//
// The last list paints at once on a remount (services/mockHistoryCache, keyed
// by account) while the fresh one loads.
const cachedFor = cachedMockHistory;

const TONE = { success: 'var(--accent-success)', amber: 'var(--color-reeAmber-text)', danger: 'var(--accent-danger)' };
const verdictLabel = (v) =>
  v === 'PASSED' ? 'Passed' : v === 'CONDITIONAL PASS' ? 'Conditional' : v === 'FAILED' ? 'Failed' : v || '—';
// The headline is the PRC general weighted average when the sitting has a
// subject breakdown, else the raw share correct — to one decimal, the way the
// results screen shows it. Rounded to a whole number, a 69.6 read "70%" beside
// a Failed pill.
const headline = (r) => (typeof r.generalAverage === 'number' ? r.generalAverage : (r.score ?? 0));
const fmtHeadline = (r) => `${typeof r.generalAverage === 'number' ? r.generalAverage.toFixed(1) : Math.round(r.score ?? 0)}%`;
// Coloured by the verdict, never by "≥ 70" alone: a 72 with a subject under
// the floor is a conditional pass, not green.
const VERDICT_TONE_KEY = { [VERDICT.PASSED]: 'success', [VERDICT.CONDITIONAL]: 'amber', [VERDICT.FAILED]: 'danger' };
const toneOf = (verdict) => VERDICT_TONE_KEY[verdict] || 'danger';
const TONE_TEXT = { success: 'var(--accent-success)', amber: 'var(--color-reeAmber-text)', danger: 'var(--accent-danger)' };
const barFill = { success: 'var(--accent-success)', amber: 'var(--color-reeAmber)', danger: 'var(--accent-danger)' };
const toneText = (verdict) => TONE_TEXT[toneOf(verdict)];
const kindLabel = (r) => (r.assignedExamTitle ? `Assigned · ${labelText(setLabel(r.assignedExamTitle))}` : null)
  || sittingKindLabel(r.kind, r.isPrcStandard) || (r.isPrcStandard ? 'One subject (PRC clock)' : 'Mock board');

// The chart's hover card. Module level: defined inside the component it was a
// new component type every render, so recharts remounted it on each one.
function ScoreTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-surface/95 backdrop-blur-md border border-border2 p-3.5 rounded-[var(--radius-default)] shadow-xl text-xs z-50 tabular-nums">
        <p className="font-semibold text-textMain mb-2 border-b border-border2 pb-2">
          {data.date} <span className="text-muted font-normal ml-2">{data.kind}</span>
        </p>
        <p className="font-semibold mb-1" style={{ color: toneText(data.verdict) }}>
          Overall: {data.overall}% · {verdictLabel(data.verdict)}
        </p>
        {data.math != null && <p className="text-reeCyan-text">Math: {data.math}%</p>}
        {data.esas != null && <p className="text-reePurple-text">ESAS: {data.esas}%</p>}
        {data.ee != null && <p className="text-reeAmber-text">EE: {data.ee}%</p>}
      </div>
    );
  }
  return null;
}

const SUBJECT_LINES = [
  { key: 'math', name: 'Math', stroke: 'var(--color-reeCyan)' },
  { key: 'esas', name: 'ESAS', stroke: 'var(--color-reePurple)' },
  { key: 'ee', name: 'EE', stroke: 'var(--color-reeAmber)' },
];

// A headline figure: the shared compact KpiTile, its value in the verdict's
// tone when it has one.
function MiniStat({ label, value, tone }) {
  return <KpiTile compact label={label} value={tone ? <span style={{ color: TONE[tone] }}>{value}</span> : value} />;
}

export default function MockBoardAnalytics() {
  const { currentUser } = useAuth();
  const [history, setHistory] = useState(cachedFor(currentUser?.uid) || []);
  const [loading, setLoading] = useState(!cachedFor(currentUser?.uid));
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null, name: '', examTitle: null });

  // An error is not an empty history: it says so and offers Try again.
  const [loadError, setLoadError] = useState(false);

  // Always asks the server. The cached rows only paint the screen while it
  // does: this used to return the cache on every visit, so a sitting finished
  // a minute ago — the results screen sends you here — wasn't listed.
  const uid = currentUser?.uid;
  // The server's list arrived: keep it, and retire this device's old ledger
  // (the server holds every sitting now).
  const applyHistory = (forUid, data) => {
    rememberMockHistory(forUid, data);
    setHistory(data);
    setLoadError(false);
    setLoading(false);
    purgeSimulationLedger(forUid).catch(() => {});
    dropLegacyLedger().catch(() => {});
  };

  // Refresh and Try again.
  const loadHistory = async (forceSync = false) => {
    if (!uid) return;
    const cached = cachedFor(uid);
    if (cached) setHistory(cached);
    setLoading(!cached);
    try {
      applyHistory(uid, await fetchMockHistory(20));
      if (forceSync) toast.success('History refreshed.');
    } catch {
      if (!cached) setLoadError(true);
      else if (forceSync) toast.error('Couldn’t refresh — showing the last list on this device.');
      setLoading(false);
    }
  };

  // Every visit asks the server; the cached rows paint meanwhile (the
  // initial state). State is set only in the request's callbacks.
  useEffect(() => {
    if (!uid) return undefined;
    let live = true;
    fetchMockHistory(20).then(
      (data) => { if (live) applyHistory(uid, data); },
      () => { if (live) { if (!cachedFor(uid)) setLoadError(true); setLoading(false); } },
    );
    return () => { live = false; };
  }, [uid]);

  // `examTitle`: the sitting was a try at an assigned exam. Deleting it takes
  // it out of that exam's tries and the reviewer's results too.
  const requestDelete = (id, name, examTitle = null) => setDeleteModal({ isOpen: true, id, name, examTitle });
  const closeDelete = () => setDeleteModal({ isOpen: false, id: null, name: '', examTitle: null });

  // Undo: the server clears the flag, then the list is read again.
  const undoDelete = async (id, examTitle) => {
    try {
      await unhideExamSession(id);
      if (examTitle) forgetAssignedExams();
      applyHistory(uid, await fetchMockHistory(20));
      toast.success('Sitting restored.');
    } catch {
      toast.error('Couldn’t restore the sitting. Try again.');
    }
  };

  const confirmDelete = async () => {
    const { id, name, examTitle } = deleteModal;
    try {
      await hideExamSession(id);
      const updated = history.filter((h) => h.id !== id);
      rememberMockHistory(uid, updated);
      setHistory(updated);
      // The Assigned tab's list is kept 30 s: ask again so the exam moves back to To take.
      if (examTitle) forgetAssignedExams();
      toast((t) => (
        <span className="flex items-center gap-3">
          {examTitle ? `Removed the ${name} try at ${examTitle}.` : `Removed the ${name} sitting from history.`}
          <Button size="sm" variant="secondary" onClick={() => { toast.dismiss(t.id); undoDelete(id, examTitle); }}>Undo</Button>
        </span>
      ), { duration: 6000 });
    } catch {
      toast.error('Could not update the history. Try again.');
    } finally {
      closeDelete();
    }
  };

  const chartData = [...history].reverse().map((run, index) => ({
    // Dated, so the trend reads as a timeline ("Oct 3"), not "Run 7".
    name: `${new Date(run.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}${history.filter((h) => new Date(h.date).toDateString() === new Date(run.date).toDateString()).length > 1 ? ` (${index + 1})` : ''}`,
    date: new Date(run.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    kind: kindLabel(run),
    overall: Math.round(headline(run) * 10) / 10,
    // `?? null`, not `|| null`: a 0% subject is a real score, not a gap.
    math: run.subjectScores?.Mathematics ?? null,
    esas: run.subjectScores?.ESAS ?? null,
    ee: run.subjectScores?.EE ?? null,
    verdict: run.verdict,
  }));

  const totalRuns = history.length;
  const avgScore = totalRuns > 0 ? Math.round((history.reduce((a, c) => a + headline(c), 0) / totalRuns) * 10) / 10 : 0;
  const passCount = history.filter((h) => isPassingVerdict(h.verdict)).length;
  const passRate = totalRuns > 0 ? Math.round((passCount / totalRuns) * 100) : 0;

  const columns = [
    {
      key: 'date',
      label: 'Date',
      sortable: true,
      sortAccessor: (r) => new Date(r.date).getTime(),
      render: (r) => (
        <span className="text-muted2 whitespace-nowrap">
          {new Date(r.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
      ),
    },
    { key: 'type', label: 'Type', wrap: true, render: (r) => kindLabel(r) },
    {
      key: 'subject',
      label: 'Subject',
      render: (r) => (r.targetSubject && !['blended', 'BLENDED'].includes(r.targetSubject) ? r.targetSubject : 'All subjects'),
    },
    { key: 'items', label: 'Items', align: 'right', render: (r) => r.totalQuestions },
    {
      key: 'score',
      label: 'Score',
      align: 'right',
      sortable: true,
      sortAccessor: (r) => headline(r),
      render: (r) => (
        <span className="font-semibold tabular-nums" style={{ color: toneText(r.verdict) }}>
          {fmtHeadline(r)}
        </span>
      ),
    },
    {
      // Against the sitting before it of the same format (sittingDelta.js).
      key: 'change',
      label: 'Change',
      align: 'right',
      render: (r) => {
        const change = sittingChange(history, r.id);
        return <span className="text-muted2 tabular-nums whitespace-nowrap">{change ? changeWords(change.overall) : '—'}</span>;
      },
    },
    { key: 'verdict', label: 'Verdict', render: (r) => <StatusPill status={r.verdict}>{verdictLabel(r.verdict)}</StatusPill> },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (r) => (
        <span className="inline-flex items-center gap-1">
          {/* Every item of the sitting, your answers beside the key. */}
          <Button as={Link} to={`/exams/sittings/${encodeURIComponent(r.id)}`} size="sm" variant="ghost" aria-label={`Review the ${new Date(r.date).toLocaleDateString()} sitting`}>
            Review
          </Button>
          <Button
            size="icon"
            variant="ghost"
            tone="danger"
            onClick={(e) => { e.stopPropagation(); requestDelete(r.id, new Date(r.date).toLocaleDateString(), r.assignedExamTitle || null); }}
            aria-label="Remove from history"
            className="text-muted"
          >
            <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </span>
      ),
    },
  ];

  // Nothing sat yet: one invitation, not zeroes and two empty panels.
  const nothingYet = !loading && !loadError && history.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {/* Trajectory: mini-stats + chart */}
      <Panel
        icon={BarChart3}
        eyebrow="Mock boards"
        title="Mock score trend"
        action={
          <Button variant="secondary" size="sm" onClick={() => loadHistory(true)}>
            <RefreshCw size={14} strokeWidth={1.75} /> Sync
          </Button>
        }
        bodyClassName="flex flex-col gap-5"
      >
        {/* Over the latest 20 sittings, which is what the list holds. Until
            the first list arrives they are placeholders: they used to read
            "0", "0%" and "0 of 0" while it loaded. */}
        {!nothingYet && (
          <Grid kind="trio" gap="sm">
            {loading && history.length === 0 ? (
              [0, 1, 2].map((i) => <Skeleton key={i} className="h-[5.5rem] rounded-[var(--radius-lg)]" />)
            ) : (
              <>
                <MiniStat label="Sittings (last 20)" value={totalRuns} />
                <MiniStat label="Average" value={`${avgScore}%`} tone={avgScore >= GENERAL_AVERAGE ? 'success' : 'amber'} />
                <MiniStat label="Passed" value={`${passCount} of ${totalRuns}`} tone={passRate >= 70 ? 'success' : 'danger'} />
              </>
            )}
          </Grid>
        )}

        {loading ? (
          <SkeletonChart className="h-[320px]" />
        ) : loadError ? (
          <EmptyState
            compact
            icon={CloudOff}
            title="Couldn’t load your mock history"
            description="Check your connection and try again."
            action={<Button size="sm" onClick={() => loadHistory()}>Try again</Button>}
          />
        ) : chartData.length === 0 ? (
          <EmptyState
            compact
            icon={BarChart3}
            title="No mock boards yet"
            description="Finish one to plot your scores against the 70% pass line."
            action={<Button as={Link} to="/exams?tab=mock" size="sm">Take a mock board</Button>}
          />
        ) : (
          <div className="h-[320px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 16, right: 4, bottom: 0, left: -18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-light)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} dy={8} interval="preserveStartEnd" minTickGap={12} />
                <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} domain={[0, 100]} />
                <Tooltip content={<ScoreTooltip />} cursor={{ fill: 'color-mix(in srgb, var(--text-main) 5%, transparent)' }} />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '16px' }} iconType="circle" />
                <ReferenceLine
                  y={70}
                  stroke="var(--accent-danger)"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  label={{ position: 'insideTopRight', value: '70% pass line', fill: 'var(--accent-danger)', fontSize: 12, fontWeight: 600 }}
                />
                {/* `fill` is the key's dot; each bar takes its verdict's colour.
                    maxBarSize, not a fixed size: twenty 38px bars overflowed a phone. */}
                <Bar dataKey="overall" name="Overall" fill="var(--text-muted)" maxBarSize={38} radius={[4, 4, 0, 0]}>
                  {chartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={`color-mix(in srgb, ${barFill[toneOf(entry.verdict)]} 22%, transparent)`}
                    />
                  ))}
                </Bar>
                {/* Only the subjects with a score here, so the key names no empty line. */}
                {SUBJECT_LINES.filter((l) => chartData.some((d) => d[l.key] != null)).map((l) => (
                  <Line key={l.key} type="monotone" dataKey={l.key} name={l.name} stroke={l.stroke} strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} connectNulls />
                ))}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      {/* Ledger table */}
      {!nothingYet && <Panel
        icon={History}
        eyebrow="History"
        title="Past sittings"
        action={<span className="text-micro text-muted2 tabular-nums">{history.length} sitting{history.length === 1 ? '' : 's'}</span>}
        bodyClassName="max-h-[520px] overflow-y-auto custom-scrollbar"
      >
        {loading ? (
          <SkeletonChart className="h-64" />
        ) : loadError ? (
          <EmptyState compact icon={CloudOff} title="Your sittings will show here once they load" />
        ) : (
          <DataTable
            columns={columns}
            rows={history}
            rowKey={(r) => r.id}
            initialSort={{ key: 'date', dir: 'desc' }}
            emptyMessage="No sittings yet. Finish a mock board or battle to see it here."
          />
        )}
      </Panel>}

      {/* Scores from outside the app, beside (never inside) the in-app ones. */}
      {/* A paper mock checked with the scanner lands here as an outside score. */}
      <OutsideScoresPanel
        inAppAverage={totalRuns > 0 ? Math.round(avgScore) : null}
        inAppCount={totalRuns}
        extraAction={(
          <Button as={Link} to="/scan?for=self" size="sm" variant="secondary">
            <ScanLine size={14} strokeWidth={1.75} aria-hidden="true" /> Check a paper sheet
          </Button>
        )}
      />

      <Modal
        open={deleteModal.isOpen}
        onClose={closeDelete}
        title="Remove from history?"
        icon={ShieldAlert}
        tone="danger"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={closeDelete}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={confirmDelete}>Remove</Button>
          </>
        }
      >
        <p className="text-sm text-muted2 leading-relaxed">
          Remove the <strong className="text-textMain">{deleteModal.name}</strong> sitting from this history?
          {deleteModal.examTitle && <> It also stops counting as a try at <strong className="text-textMain">{deleteModal.examTitle}</strong>, and leaves its results.</>}
          {' '}Its answers still count toward your analytics.
        </p>
      </Modal>
    </div>
  );
}
