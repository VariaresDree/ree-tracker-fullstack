// Today's five where it's one card among others: nothing until it's known, or offline.
// `finished`: at the end of its own session, only once all of it is in.
import DailyFiveCard from './DailyFiveCard';
import { useDailyFive } from './useDailyFive';

export default function TodayFive({ finished = false }) {
  const { five } = useDailyFive();
  if (!five || (finished && five.marks.includes(null))) return null;
  return <DailyFiveCard five={five} />;
}
