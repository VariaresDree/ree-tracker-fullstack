// One badge, opened: every level side by side, when each was reached, and what it brings.
import { Link } from 'react-router-dom';
import { levelName } from '@ree/shared/rewards';
import { Button, Modal, ProgressIndicator, cn } from '../../components/ui';
import { CheckCircle2 } from '../../components/ui/icons';
import { broughtBy } from '../people/pieces';
import BadgeArt from './BadgeArt';
import Brings from './Brings';
import { day, leftLine, nextOf, plural, shareOf } from './nextUp';

export default function BadgeSheet({ badge: b, onClose }) {
  const next = nextOf(b);
  const worn = b.level > 0;
  return (
    <Modal open onClose={onClose} size="lg" title={b.name} footer={(
      <div className="flex flex-wrap justify-end gap-2">
        {worn && <Button as={Link} to="/profile" variant={next === null || b.given ? undefined : 'ghost'} onClick={onClose}>Wear or show it</Button>}
        {next !== null && !b.given && <Button as={Link} to={b.to} onClick={onClose}>Go and do it</Button>}
      </div>
    )}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-textMain">{b.about}.</p>
        {!b.single && next !== null && (
          <div className="flex flex-col gap-1.5">
            <ProgressIndicator size="sm" value={b.count} max={next} ariaLabel={`${Math.round(shareOf(b) * 100)}% of the way to ${levelName(b.id, b.level + 1)}`} />
            <p className="text-xs text-muted2 tabular-nums">{b.count.toLocaleString()} of {next.toLocaleString()}. {leftLine(b)} for {levelName(b.id, b.level + 1)}.</p>
          </div>
        )}
        <ol className="flex flex-col divide-y divide-border">
          {b.levels.map((need, i) => {
            const held = i < b.level;
            const when = b.dates?.[i] ?? (i === b.level - 1 ? b.earnedAt : null);
            return (
              <li key={need} className="py-3 flex items-center gap-3">
                <BadgeArt badge={b} level={i + 1} dim={!held} className="size-20 sm:size-24" />
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div>
                    <p className={cn('text-sm font-semibold', held ? 'text-textMain' : 'text-muted2')}>{b.single ? 'Earned once' : levelName(b.id, i + 1)}</p>
                    {!b.single && <p className="text-xs text-muted2 tabular-nums">{plural(need, b.one)}</p>}
                    {held && <p className="text-xs text-success flex items-center gap-1"><CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />{when ? day(when) : 'Reached'}</p>}
                  </div>
                  <Brings pieces={broughtBy(b.id, i + 1)} />
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </Modal>
  );
}
