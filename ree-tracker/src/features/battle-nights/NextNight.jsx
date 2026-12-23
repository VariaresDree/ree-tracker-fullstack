// After a battle night: when the next one is, with "I'm in". Nothing for a
// one-off night, or one that was removed.
import { Card } from '../../components/ui';
import ImIn from './ImIn';
import NightReminder from './NightReminder';
import { nightWhen, phaseAt } from './nightTime';
import { useNight } from './useNights';

export default function NextNight({ nightId }) {
  const { night, now, put } = useNight(nightId);
  if (!night || phaseAt(night, now) !== 'upcoming') return null;
  return (
    <Card padding="md" className="flex flex-col gap-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-textMain">Next battle night: <span className="font-semibold">{nightWhen(night.startsAt)}</span></p>
        <ImIn night={night} onChange={put} size="sm" />
      </div>
      {night.mine && <NightReminder night={night} now={now} />}
    </Card>
  );
}
