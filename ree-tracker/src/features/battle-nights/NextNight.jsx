// After a battle night: its results to share with the class, and when the next one is, with
// "I'm in". Nothing for a night that was removed.
import { Button, Card } from '../../components/ui';
import { Share2 } from '../../components/ui/icons';
import ImIn from './ImIn';
import NightReminder from './NightReminder';
import { nightWhen, phaseAt } from './nightTime';
import { shareResults } from './shareNight';
import { useNight } from './useNights';

export default function NextNight({ nightId }) {
  const { night, now, put } = useNight(nightId);
  const next = night && phaseAt(night, now) === 'upcoming';
  if (!next && !night?.last) return null;
  return (
    <Card padding="md" className="flex flex-col gap-3">
      {night.last && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-textMain">Tell the class how it went. Whoever missed it can answer the same questions.</p>
          <Button variant="secondary" size="sm" className="self-start sm:self-center shrink-0" onClick={() => shareResults(night, now)}><Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> Share the results</Button>
        </div>
      )}
      {next && <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-textMain">Next battle night: <span className="font-semibold">{nightWhen(night.startsAt)}</span></p>
        <ImIn night={night} onChange={put} size="sm" />
      </div>}
      {next && night.mine && <NightReminder night={night} now={now} />}
    </Card>
  );
}
