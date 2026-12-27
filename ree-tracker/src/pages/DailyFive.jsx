// src/pages/DailyFive.jsx
//
// Today's five on its own page, where the group chat's link lands. The address is the same
// every day and always shows the current set.
import { Link } from 'react-router-dom';
import { Button, EmptyState, Page, PageHeader, Skeleton } from '../components/ui';
import { Users } from '../components/ui/icons';
import DailyFiveCard from '../features/daily-five/DailyFiveCard';
import { useDailyFive } from '../features/daily-five/useDailyFive';

const RULES = [
  'Five questions a day, by the board’s weights: two EE, two ESAS and one Mathematics. A new set opens at midnight.',
  'There’s no time limit, and each answer and its explanation show as you go. Your first answer to each is the one that counts here.',
  'The class sees how many have finished and the average, never who got what.',
];

export default function DailyFive() {
  const { five, error, reload } = useDailyFive();
  return (
    <Page width="reading">
      <PageHeader title="Today’s five" />
      {five ? (
        <>
          <DailyFiveCard five={five} main />
          <ul className="flex flex-col gap-2 list-disc pl-5 text-sm text-muted2">
            {RULES.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </>
      ) : error || five === null ? (
        <EmptyState
          titleAs="h2"
          icon={Users}
          title={error ? 'Couldn’t load today’s five' : 'No set today'}
          description={error ? 'Check your connection, then try again.' : 'There’s plenty else to practise.'}
          action={error ? <Button onClick={reload}>Try again</Button> : <Button as={Link} to="/practice">Go to Practice</Button>}
        />
      ) : <Skeleton className="h-48" />}
    </Page>
  );
}
