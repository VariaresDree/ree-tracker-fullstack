// src/features/admin/home/AdminHome.jsx
//
// Admin's front page: what's waiting for you, then every screen in three groups. It
// used to open on tables of question counts, with whatever was waiting behind one of
// nine tabs.
import { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/dbQueries';
import { useReconnectKey } from '../../../hooks/useConnection';
import NavRow from '../../../components/NavRow';
import { Button, Card, CardTitle, Grid, Skeleton } from '../../../components/ui';
import { CheckCircle2 } from '../../../components/ui/icons';
import { GROUPS } from '../sections';
import { needsOf, waitingIn } from './needs';

const FROM_HERE = { fromAdminHome: true };

function Needs({ status, data, onRetry }) {
  if (status === 'loading') return <div role="status" className="flex flex-col gap-2"><span className="sr-only">Checking what needs you…</span><Skeleton className="h-14" /><Skeleton className="h-14" /></div>;
  if (status === 'error') {
    return (
      <div role="status" className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted2">Couldn’t check what needs you. The screens below still open.</p>
        <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>
      </div>
    );
  }
  const needs = needsOf(data);
  return (
    <>
      {needs.length === 0 ? (
        <p className="flex items-center gap-2 text-sm text-textMain min-h-11">
          <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-[var(--accent-success)]" />
          Nothing is waiting for you.
        </p>
      ) : (
        <ul className="flex flex-col gap-1 -mx-2">
          {needs.map((n) => (
            <li key={n.id}><NavRow icon={n.icon} iconTone={n.urgent ? 'var(--accent-danger)' : 'var(--color-reeAmber-text)'} label={n.title} detail={n.detail} to={n.to} state={FROM_HERE} /></li>
          ))}
        </ul>
      )}
      {data.jobs === null && <p className="text-xs text-muted2">The scheduled jobs couldn’t be checked just now.</p>}
    </>
  );
}

/** `last`: what the page read before, shown while it reads again, so nothing jumps. */
export default function AdminHome({ last = null, onRead = () => {} }) {
  const [state, setState] = useState({ status: last ? 'done' : 'loading', data: last });
  const [tries, setTries] = useState(0);
  const reconnect = useReconnectKey();
  useEffect(() => {
    let live = true;
    apiRequest('/api/admin/needs-you')
      .then((data) => {
        if (!data?.counts) throw new Error('No counts.');
        if (!live) return;
        setState({ status: 'done', data });
        onRead(data);
      })
      // What was read before is still worth showing.
      .catch(() => { if (live) setState((s) => (s.data ? s : { status: 'error', data: null })); });
    return () => { live = false; };
  }, [tries, reconnect, onRead]);
  const retry = () => { setState({ status: 'loading', data: null }); setTries((n) => n + 1); };

  const counts = state.data?.counts;
  const waiting = state.data ? waitingIn(state.data) : {};
  const aboutOf = (s) => (s.id === 'learners' && counts ? `${counts.active} active this week, ${counts.quiet} quiet` : s.about);

  return (
    <div className="flex flex-col gap-6">
      <Card as="section" padding="md" className="flex flex-col gap-3" aria-labelledby="needs-you">
        <CardTitle size="lg" id="needs-you">What needs you</CardTitle>
        <Needs status={state.status} data={state.data} onRetry={retry} />
      </Card>
      <Grid kind="cards" gap="lg" className="items-start">
        {GROUPS.map((g) => (
          <section key={g.id} aria-labelledby={`admin-${g.id}`} className="flex flex-col gap-1 min-w-0">
            <h2 id={`admin-${g.id}`} className="px-3 text-sm font-semibold text-muted2">{g.label}</h2>
            <ul className="flex flex-col gap-1">
              {g.sections.map((s) => (
                <li key={s.id}><NavRow id={`admin-row-${s.id}`} icon={s.icon} label={s.label} detail={aboutOf(s)} waiting={waiting[s.id]} to={`/admin?tab=${s.id}`} state={FROM_HERE} /></li>
              ))}
            </ul>
          </section>
        ))}
      </Grid>
    </div>
  );
}
