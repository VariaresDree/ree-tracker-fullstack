// src/features/rankings/ListState.jsx
//
// The shared loading and error looks of the three tabs.
import { Button, Skeleton } from '../../components/ui';

export const ListSkeleton = () => <Skeleton className="h-64" />;

export function LoadError({ onRetry, message = "Couldn't load the rankings." }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
      <p className="text-sm text-muted2">{message}</p>
      <Button variant="secondary" onClick={onRetry}>Retry</Button>
    </div>
  );
}
