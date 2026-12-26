// The road (2026-12-26): ten stops across a painting, and every badge level is a step along
// it. The markers stand on the painting's own points (roadStops.js); a tap says what a stop
// asks and brings. On a phone it scrolls sideways, opening where you are.
import { useEffect, useRef, useState } from 'react';
import Avatar from '../../components/Avatar';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../store/useStore';
import { Badge, Button, Card, cn } from '../../components/ui';
import { Link } from 'react-router-dom';
import { broughtBy } from '../people/pieces';
import BadgeArt from './BadgeArt';
import Brings from './Brings';
import { ROAD_SIZE, STOPS } from './roadStops';

const [W, H] = ROAD_SIZE;
const steps = (n) => `${n} badge ${n === 1 ? 'level' : 'levels'}`;

export default function RoadCard({ road }) {
  const { currentUser } = useAuth();
  const avatar = useStore((s) => s.stats?.avatar);
  const here = road.level; // stops reached
  const next = Math.min(here, STOPS.length - 1);
  const [at, setAt] = useState(next);
  const strip = useRef(null);
  useEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = (STOPS[next].at[0] / W) * el.scrollWidth - el.clientWidth / 2;
  }, [next]);

  const stop = STOPS[at];
  const reached = at < here;
  const left = Math.max(1, road.levels[at] - road.count);
  const brings = broughtBy('road', at + 1);
  return (
    <Card as="section" aria-labelledby="road" padding="none" className="overflow-hidden">
      <div className="px-4 pt-4 pb-3 flex flex-col gap-1">
        <h2 id="road" className="text-h2 text-textMain">The road</h2>
        <p className="text-sm text-muted2">
          Every level of every badge is a step. You’ve taken {road.count}.{' '}
          {here < STOPS.length ? <>{Math.max(1, road.levels[here] - road.count)} more to <span className="font-semibold text-textMain">{STOPS[here].name}</span>.</> : 'You’re at the summit.'}
        </p>
      </div>
      <div ref={strip} className="overflow-x-auto overscroll-x-contain bg-surface2">
        <div className="relative min-w-[58rem]" style={{ aspectRatio: `${W} / ${H}` }}>
          <img src="/rewards/scenery/road.svg" alt="" width={W} height={H} draggable="false" className="absolute inset-0 size-full" />
          <ol aria-label="Stops on the road">
            {STOPS.map((s, i) => (
              <li key={s.name} className="absolute -translate-x-1/2 -translate-y-[86%]" style={{ left: `${(s.at[0] / W) * 100}%`, top: `${(s.at[1] / H) * 100}%` }}>
                <button
                  type="button" aria-pressed={i === at} aria-label={`Stop ${i + 1}, ${s.name}. ${i < here ? 'Reached' : steps(road.levels[i])}`} onClick={() => setAt(i)}
                  className={cn('relative block size-16 rounded-[var(--radius-default)] cursor-pointer transition-transform duration-150 hover:scale-110 motion-reduce:transition-none', i === at && 'scale-110 ring-2 ring-[var(--accent)] bg-[color-mix(in_srgb,var(--bg-surface)_45%,transparent)]')}
                >
                  <BadgeArt badge={{ id: 'road', level: i < here ? i + 1 : 0 }} level={i + 1} dim={i >= here} className={cn('size-full', i >= here && 'opacity-85')} />
                  {i === here - 1 && <Avatar name={currentUser?.displayName || currentUser?.email} avatar={avatar} className="absolute -top-6 left-1/2 -translate-x-1/2 !w-8 !h-8 !text-xs ring-2 ring-[var(--bg-surface)]" />}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div aria-live="polite" className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-textMain">Stop {at + 1} · {stop.name}{reached && <Badge tone="success">Reached</Badge>}</p>
          <p className="text-sm text-muted2">{reached ? `At ${steps(road.levels[at])}. What it brings is yours to wear.` : `At ${steps(road.levels[at])}: ${left} more.`}</p>
          {reached && <Button as={Link} to="/profile" size="sm" variant="secondary" className="self-start mt-1">Wear it</Button>}
        </div>
        <Brings pieces={brings} />
      </div>
    </Card>
  );
}
