// src/features/analytics/WeakSignalsPanel.jsx
//
// The cross-session registry (GET /api/analytics/deep/weak-signals):
//   • blind spots — topics answered CONFIDENTLY wrong often enough to matter;
//     the most actionable signal in the app, because the learner doesn't know
//     they don't know;
//   • time sinks — topics whose median answer runs past the 3-minute board pace;
//   • the latest questions answered confidently wrong.
// Every row ends in an action. The per-exam blind spots and slow items already
// existed on the results screen; nothing tracked them across sessions.
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, CardTitle, EmptyState } from '../../components/ui';
import { ArrowRight, Crosshair } from '../../components/ui/icons';
import { drillPreset, launchPractice } from '../active-recall/presets';
import { BLIND_SPOT_MIN_ATTEMPTS, toDisplaySubject, TIME_SINK_MS } from '@ree/shared';
import { formatDuration as fmtSecs } from '../../utils/time';
import SmartText from '../../components/SmartText';


export default function WeakSignalsPanel({ data }) {
  const navigate = useNavigate();
  const blindSpots = data?.blindSpots || [];
  const timeSinks = data?.timeSinks || [];
  const recent = data?.recentConfidentMisses || [];
  const drill = (t, mode) => launchPractice(navigate, drillPreset({ topicId: t.topicId, topic: t.topic, subject: t.subject, mode }));

  if (blindSpots.length === 0 && timeSinks.length === 0 && recent.length === 0) {
    return (
      <Card elevated>
        <EmptyState
          icon={Crosshair}
          title="No blind spots or time sinks yet"
          description="Pick a confidence level on every answer — a topic you get wrong while sure is the signal this page tracks."
          action={<Button onClick={() => navigate('/practice')}>Start a practice set</Button>}
        />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Card elevated padding="md" className="flex flex-col gap-3">
        <div>
          <CardTitle>Blind spots</CardTitle>
          <p className="text-xs text-muted2">Topics you often answer confidently and get wrong. Fix these first — you don&apos;t know you don&apos;t know them.</p>
        </div>
        {blindSpots.length === 0 ? (
          <p className="text-sm text-muted2">
            {recent.length > 0
              ? `No topic has enough of these yet. One is listed after ${BLIND_SPOT_MIN_ATTEMPTS} confident misses, once they’re a regular part of its answers. Your latest ones are below.`
              : 'None — your confident answers are holding up.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {blindSpots.map((b) => (
              <li key={`${b.subject}:${b.topic}`} className="flex items-center gap-3 p-3 rounded-[var(--radius-default)] bg-surface2 border border-border">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-textMain truncate">{b.topic}</p>
                  <p className="text-xs text-muted2 tabular-nums">
                    {toDisplaySubject(b.subject)} · {b.confidentMisses} confident misses of {b.attempts} answers ({Math.round(b.rate * 100)}%)
                  </p>
                </div>
                <Button size="sm" onClick={() => drill(b, 'blind-spot')}>Fix this</Button>
              </li>
            ))}
          </ul>
        )}
        <Link to="/progress?tab=confidence" onClick={() => window.scrollTo?.(0, 0)} className="self-start inline-flex items-center gap-1 pointer-coarse:min-h-11 text-sm font-medium text-[var(--accent-text)] hover:underline underline-offset-2">
          How sure you were, against how you did <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
        </Link>
      </Card>

      <Card elevated padding="md" className="flex flex-col gap-3">
        <div>
          <CardTitle>Time sinks</CardTitle>
          <p className="text-xs text-muted2">Topics whose median answer runs past the {Math.round(TIME_SINK_MS / 60000)}-minute board pace.</p>
        </div>
        {timeSinks.length === 0 ? (
          <p className="text-sm text-muted2">None — you&apos;re inside the board pace everywhere.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {timeSinks.map((t) => (
              <li key={`${t.subject}:${t.topic}`} className="flex flex-wrap items-center gap-3 p-3 rounded-[var(--radius-default)] bg-surface2 border border-border">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-textMain truncate">{t.topic}</p>
                  <p className="text-xs text-muted2">{toDisplaySubject(t.subject)} · median {fmtSecs(t.medianSecs)} per item</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => navigate('/library?tab=formulas', { state: { subject: t.subject, topic: t.topic, kind: 'formula' } })}>
                    Formula cards
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => drill(t)}>Drill</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {recent.length > 0 && (
        <Card elevated padding="md" className="flex flex-col gap-3">
          <CardTitle>Recently answered confidently wrong</CardTitle>
          <ul className="flex flex-col gap-2">
            {/* The question renders its maths (it printed the raw "$\\frac{…}$"),
                and each row ends in an action like the cards above. */}
            {recent.map((m) => (
              <li key={m.questionId} className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-3 rounded-[var(--radius-default)] bg-surface2 border border-border">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted2">{toDisplaySubject(m.subject)}{m.subtopic ? ` · ${m.subtopic}` : ''} · {new Date(m.answeredAt).toLocaleDateString()}</p>
                  <div className="text-sm text-textMain line-clamp-3"><SmartText text={m.text} /></div>
                </div>
                {m.subtopic && (
                  <Button size="sm" variant="ghost" onClick={() => drill({ topic: m.subtopic, subject: m.subject }, 'blind-spot')} aria-label={`Drill ${m.subtopic}`}>
                    Drill
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
