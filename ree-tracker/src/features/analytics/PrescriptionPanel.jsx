import { Card, CardHeader, CardEyebrow, CardTitle, CardBody, ActionRow, Button, Skeleton } from '../../components/ui';
import { BookOpen, Crosshair, Layers, RotateCcw, Target } from '../../components/ui/icons';
import { useForecast } from '../../hooks/useForecast';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';

// Prescription panel — concrete next 3 actions derived from the forecast
// (engine/forecast buildPrescription). Types, in the order the engine ranks
// them: BLIND_SPOT (a topic answered confidently wrong), DRILL (the costliest
// gap by decayed mastery × syllabus weight), SRS_DUE (the spaced-review
// queue), FORMULA_CARDS (a topic eating the clock), READ (barely started).
// SRS_REVIEW is the v1 type, kept so an old persisted snapshot still renders.

// One-line definition of the feature so the user always understands what
// the card is for, even when no actions have been generated yet.
const ABOUT_PRESCRIPTION =
  'Three next steps targeting your weakest topics.';

const ACTIONS = {
  BLIND_SPOT: { label: 'Blind spot', icon: Crosshair, tone: 'danger' },
  DRILL: { label: 'Targeted drill', icon: Target, tone: 'accent' },
  SRS_DUE: { label: 'Spaced review', icon: RotateCcw, tone: 'success' },
  FORMULA_CARDS: { label: 'Formula cards', icon: Layers, tone: 'amber' },
  READ: { label: 'Read source', icon: BookOpen, tone: 'signal' },
  SRS_REVIEW: { label: 'Spaced review', icon: RotateCcw, tone: 'success' },
};

export function PrescriptionPanel({ onAction }) {
  const { snapshot, loading, refresh } = useForecast();
  const isOnline = useNetworkStatus();

  if (loading && !snapshot) {
    return (
      <Card elevated>
        <CardHeader>
          <div>
            <CardEyebrow>Recommended fixes</CardEyebrow>
            <CardTitle>Picking your highest-leverage actions</CardTitle>
          </div>
        </CardHeader>
        <CardBody className="space-y-3">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </CardBody>
      </Card>
    );
  }

  // Missing snapshot = the forecast couldn't be reached (not "no data": the
  // backend always returns an estimate when it can respond). Offline, the
  // request returns nothing without an error, and this used to read
  // "Connecting..." for as long as the page stayed open.
  if (!snapshot) {
    return (
      <Card elevated>
        <CardHeader>
          <div>
            <CardEyebrow>Recommended fixes</CardEyebrow>
            <CardTitle>{isOnline ? "Couldn't load your recommended fixes" : 'Unavailable offline'}</CardTitle>
          </div>
        </CardHeader>
        <CardBody className="flex flex-col items-start gap-3">
          <p className="text-muted2 text-sm">
            {isOnline
              ? 'The forecast didn’t answer. Try again in a moment.'
              : 'They come from your forecast, which needs a connection.'}
          </p>
          {isOnline && <Button size="sm" variant="secondary" onClick={refresh} disabled={loading}>Try again</Button>}
        </CardBody>
      </Card>
    );
  }

  const actions = snapshot?.recommendedActions ?? [];

  return (
    <Card elevated>
      <CardHeader>
        <div>
          <CardEyebrow>Recommended fixes</CardEyebrow>
          <CardTitle>Three actions to close your widest gaps</CardTitle>
        </div>
      </CardHeader>
      <CardBody>
        {actions.length === 0 ? (
          <p className="text-muted2 text-sm">
            {ABOUT_PRESCRIPTION} Answer a few questions and they appear here.
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-border">
            {actions.map((a, i) => {
              const { label, icon, tone } = ACTIONS[a.type] || { label: a.type, icon: Target };
              const topic = a.payload?.topic ?? (a.type === 'SRS_DUE' ? 'Review queue' : '—');
              return <ActionRow key={i} icon={icon} tone={tone} title={topic} detail={`${label}: ${a.reason}`} cta="Start" label={`Start: ${topic}`} onClick={() => onAction?.(a)} />;
            })}
          </ol>
        )}
      </CardBody>
    </Card>
  );
}
