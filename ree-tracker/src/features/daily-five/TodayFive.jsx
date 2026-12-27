// Today's five where it's one card among others: nothing without a set, or offline.
// `finished`: at the end of its own session, only once all of it is in.
// `placeholder`: holds its place while it loads.
import DailyFiveCard from './DailyFiveCard';
import { useDailyFive } from './useDailyFive';

export default function TodayFive({ finished = false, placeholder = null }) {
  const { five, loading } = useDailyFive();
  if (loading) return placeholder;
  if (!five || (finished && five.marks.includes(null))) return null;
  return <DailyFiveCard five={five} />;
}
