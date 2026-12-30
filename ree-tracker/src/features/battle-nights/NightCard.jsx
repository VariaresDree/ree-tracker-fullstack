// A battle night: when, what, who is going, and the one thing to do now (say
// "I'm in", join the lobby, or join the battle that's running). The same card
// on Today, Exams › Battles and the night's own page.
import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button, Card, CardTitle } from '../../components/ui';
import { Share2, Swords } from '../../components/ui/icons';
import ImIn from './ImIn';
import LastNight from './LastNight';
import NightReminder from './NightReminder';
import { enterNight } from './nightsApi';
import { goingNames, nightWhen, nowText, phaseAt, untilText } from './nightTime';
import { nightSummary, shareNight } from './shareNight';

export default function NightCard({ night, now, onChange, onStale, title = 'Battle night', main = false, children }) {
  const navigate = useNavigate();
  const headingId = useId();
  const [entering, setEntering] = useState(false);
  const phase = phaseAt(night, now);
  const joinable = phase === 'open' || phase === 'live';
  // Already in tonight's: 'playing', or 'done' once submitted (the server says).
  const part = phase === 'live' ? night.part : null;

  const enter = async () => {
    setEntering(true);
    try {
      const { battleId } = await enterNight(night.id);
      // Back into a running exam directly: its clock is going, and the answers so far come back with it.
      navigate(part === 'playing' ? `/simulator?battleId=${battleId}` : `/battle/${battleId}`);
    } catch (err) {
      toast.error(err?.message === '[OFFLINE]' ? 'You’re offline. The lobby needs a connection.' : err?.message || 'Couldn’t open the lobby. Try again.');
      setEntering(false);
      onStale?.();
    }
  };

  return (
    <Card as="section" variant={joinable ? 'hero' : undefined} padding={joinable ? undefined : 'md'} aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <CardTitle id={headingId} className="flex items-center gap-2">
          <Swords size={18} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--accent-danger)' }} /> {title}
        </CardTitle>
        {phase === 'upcoming' && <span className="text-sm text-muted2 tabular-nums">{untilText(night.startsAt, now)}</span>}
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-textMain">{nightWhen(night.startsAt)}</p>
        <p className="text-sm text-muted2">{nightSummary(night)}{night.weekly ? ' · every week' : ''}</p>
        {joinable && <p className="text-sm text-textMain tabular-nums">{nowText(night, now)}</p>}
        {phase === 'live' && (
          <p className="text-xs text-muted2">
            {part === 'playing' ? 'You’re in this one. Your answers so far are saved.'
              : part === 'done' ? 'Your answers are in. Places come when everyone has finished, or when time is up.'
                : 'Just joining? You get a place in the results, and your rating stays the same.'}
          </p>
        )}
        {phase === 'over' && <p className="text-sm text-textMain">{night.phase === 'over' ? 'This battle night is over.' : 'This one has ended.'}</p>}
        {!joinable && phase !== 'over' && (
          <p className="text-sm text-muted2 [overflow-wrap:anywhere]">
            {night.goingCount > 0 ? <><span className="text-textMain tabular-nums">{night.goingCount} going:</span> {goingNames(night.going)}</> : 'No one has signed up yet. Be the first: the class sees your name.'}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {joinable && <Button onClick={enter} loading={entering} disabled={entering}>{phase !== 'live' ? 'Join the lobby' : part === 'playing' ? 'Go back in' : part === 'done' ? 'See who’s left' : 'Join now'}</Button>}
        {phase === 'upcoming' && <ImIn night={night} onChange={onChange} main={main} />}
        {phase !== 'over' && (
          <Button variant="ghost" onClick={() => shareNight(night)}><Share2 size={16} strokeWidth={1.75} aria-hidden="true" /> Share</Button>
        )}
        {children}
      </div>
      {phase === 'upcoming' && night.mine && <NightReminder night={night} now={now} />}
      {!joinable && night.last && !night.last.played && night.last.answered < night.last.count && <LastNight night={night} />}
    </Card>
  );
}
