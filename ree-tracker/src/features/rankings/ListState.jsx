// src/features/rankings/ListState.jsx
//
// The shared loading and error looks of the three tabs. A request that failed
// because the device is offline (apiRequest's '[OFFLINE]') says so.
import { Button, Skeleton } from '../../components/ui';

/** The shape of what's coming: your standing, the three steps, then rows. */
export const ListSkeleton = () => (
  <div className="@container flex flex-col gap-2">
    <Skeleton className="h-28 mb-4" />
    <div className="grid grid-cols-3 items-end gap-2 @2xl:gap-4 pb-1">{['h-56', 'h-64', 'h-52'].map((h) => <Skeleton key={h} className={h} />)}</div>
    {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-17" />)}
  </div>
);

const OFFLINE_MESSAGE = "You're offline. Reconnect to see the leaderboard.";

export function LoadError({ onRetry, error = null, message = "Couldn't load the leaderboard." }) {
  const text = error?.message === '[OFFLINE]' ? OFFLINE_MESSAGE : message;
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-sm text-muted2">{text}</p>
      <Button variant="secondary" onClick={onRetry}>Retry</Button>
    </div>
  );
}
