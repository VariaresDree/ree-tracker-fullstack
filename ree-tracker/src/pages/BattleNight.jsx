// src/pages/BattleNight.jsx
//
// A battle night's own page, where the group chat's link lands: when it is, who
// is going, and the way into the lobby. A weekly night keeps this address, and
// always shows its next date.
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Page, PageHeader, Skeleton } from '../components/ui';
import { ChevronLeft, Swords } from '../components/ui/icons';
import NightCard from '../features/battle-nights/NightCard';
import { useNight } from '../features/battle-nights/useNights';

const RULES = [
  'The lobby opens 10 minutes before. The battle starts by itself, on time, with whoever is there.',
  'It needs three players. With fewer, it waits 10 minutes, then it’s called off.',
  'Everyone gets the same questions. Come late and you get the time that’s left.',
  'You don’t have to sign up to play, but it tells the others you’re coming.',
];

export default function BattleNight() {
  const { nightId } = useParams();
  const navigate = useNavigate();
  const { night, now, error, put, reload } = useNight(nightId);

  return (
    <Page width="reading">
      <Button variant="ghost" size="sm" className="self-start -mb-2 text-muted hover:text-textMain" onClick={() => navigate('/exams?tab=battles')}>
        <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" /> Back to Exams
      </Button>
      <PageHeader title="Battle night" />
      {night ? (
        <>
          <NightCard night={night} now={now} onChange={put} onStale={reload} main title={night.weekly ? 'Every week' : 'One night'} />
          <ul className="flex flex-col gap-2 list-disc pl-5 text-sm text-muted2">
            {RULES.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </>
      ) : error ? (
        <EmptyState
          titleAs="h2"
          icon={Swords}
          title={error.status === 404 ? 'No battle night here' : 'Couldn’t load this battle night'}
          description={error.status === 404 ? 'It may have been removed. The coming ones are in Exams › Battles.' : 'Check your connection, then try again.'}
          action={error.status === 404
            ? <Button as={Link} to="/exams?tab=battles">Go to Battles</Button>
            : <Button onClick={reload}>Try again</Button>}
        />
      ) : <Skeleton className="h-48" />}
    </Page>
  );
}
