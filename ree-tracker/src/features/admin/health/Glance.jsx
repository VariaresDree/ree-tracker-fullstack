// src/features/admin/health/Glance.jsx
//
// The top of App health: is everything working? One line each for AI, the jobs, the
// versions and the errors (systemState.js), and a tap goes to its details.
import { Card, CardTitle } from '../../../components/ui';
import NavRow from '../../../components/NavRow';
import { CheckCircle2, Info, ShieldAlert, TriangleAlert } from '../../../components/ui/icons';
import { verdictOf } from './systemState';

const LOOK = {
  good: { icon: CheckCircle2, tone: 'var(--accent-success)', said: 'Working' },
  look: { icon: TriangleAlert, tone: 'var(--color-reeAmber-text)', said: 'Worth a look' },
  bad: { icon: ShieldAlert, tone: 'var(--accent-danger)', said: 'Not working' },
  unknown: { icon: Info, tone: 'var(--text-muted2)', said: 'Not known' },
};

const goTo = (id) => (e) => {
  const target = document.getElementById(`health-${id}`);
  if (!target) return;
  e.preventDefault();
  target.scrollIntoView?.({ block: 'start' });
  target.focus?.({ preventScroll: true });
};

export default function Glance({ lines }) {
  return (
    <Card as="section" padding="md" aria-labelledby="system-glance" className="flex flex-col gap-3">
      <CardTitle size="lg" id="system-glance">{verdictOf(lines)}</CardTitle>
      <ul className="flex flex-col gap-1 -mx-2">
        {lines.map((l) => {
          const look = LOOK[l.state];
          return (
            <li key={l.id}>
              <NavRow
                icon={look.icon} iconTone={look.tone} label={<>{l.label}<span className="sr-only">: {look.said}</span></>} detail={l.text}
                {...(l.id === 'ai' ? { to: '/admin?tab=ai', replace: true } : { to: `/admin?tab=health#health-${l.id}`, onClick: goTo(l.id) })}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
