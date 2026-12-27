// The next battle night, on Today. It asks to go first (`onUrgent`) while its
// lobby is open or it is running. Nothing shows without one, or offline;
// `placeholder` holds its place while it loads.
import { useEffect } from 'react';
import NightCard from './NightCard';
import { phaseAt } from './nightTime';
import { useNights } from './useNights';

export default function TodayNight({ onUrgent, placeholder = null }) {
  const { nights, loading, now, put, reload } = useNights();
  const night = nights?.find((n) => phaseAt(n, now) !== 'over');
  const urgent = !!night && phaseAt(night, now) !== 'upcoming';
  useEffect(() => { onUrgent(urgent); }, [urgent, onUrgent]);
  if (loading) return placeholder;
  return night ? <NightCard night={night} now={now} onChange={put} onStale={reload} /> : null;
}
