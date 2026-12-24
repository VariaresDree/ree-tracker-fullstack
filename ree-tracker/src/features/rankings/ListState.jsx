// src/features/rankings/ListState.jsx
//
// The shared loading and error looks of the three tabs. A request that failed
// because the device is offline (apiRequest's '[OFFLINE]') says so.
import { Button, Skeleton } from '../../components/ui';

export const ListSkeleton = () => <Skeleton className="h-64" />;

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
