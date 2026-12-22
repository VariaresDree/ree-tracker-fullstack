// src/components/OfflineStatusBadge.jsx
// Compact connectivity + offline-readiness indicator for the app shell. Shows:
//   • online / reconnecting / offline: "Reconnecting…" when the device is
//     online but the server isn't answering (it's waking up, or the network
//     blipped); it clears by itself when the server answers,
//   • how many items are cached for offline sessions (and their freshness),
//   • a count of unsynced attempts / deferred writes still waiting to upload,
//   • a one-tap "Download" to (re)build the offline pack.
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useConnection } from '../hooks/useConnection';
import { useOfflinePack } from '../hooks/useOfflinePack';
import { useStore } from '../store/useStore';
import { PRACTICE_BATCH_SIZE } from '../store/syncBatch';
import { Suspense, lazy } from 'react';
// Loaded only when a write has failed for good: most sessions never need it,
// and it was 5.8 kB of every first download. The service worker precaches it,
// so it still opens offline, where failed writes show up.
const SyncIssues = lazy(() => import('./SyncIssues'));

const relTime = (ts) => {
    if (!ts) return 'never';
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
};

export default function OfflineStatusBadge({ collapsed = false }) {
    const isOnline = useNetworkStatus();
    const { backendUp } = useConnection();
    const reconnecting = !isOnline && !backendUp && navigator.onLine;
    const state = isOnline ? 'Online' : reconnecting ? 'Reconnecting…' : 'Offline';
    const { meta, isRefreshing, refresh } = useOfflinePack();
    // Counts, not the queues: a queue whose contents change at the same
    // length (a write replaced by a newer one) no longer re-renders the badge.
    // Answers practice is holding on purpose aren't waiting for anything while
    // online. Offline they are, and so is a group that should have gone.
    const pending = useStore((s) => {
        const answers = s.syncQueue?.length || 0;
        const held = isOnline && s.practiceHold && answers < PRACTICE_BATCH_SIZE;
        return (held ? 0 : answers) + (s.pendingWrites?.length || 0);
    });
    const issues = useStore((s) => s.deadLetters?.length || 0);
    const total = meta?.total || 0;
    const ready = total > 0;

    // The same words for the collapsed rail and the full badge. The rail's state
    // lived only in a hover title, which a screen reader never got.
    const summary = `${state} · ${ready ? `${total} questions saved for offline` : 'no offline pack'}${pending ? ` · ${pending} waiting to sync` : ''}${issues ? ` · ${issues} sync issue${issues === 1 ? '' : 's'}` : ''}`;

    if (collapsed) {
        return (
            <div
                title={summary}
                className="w-10 h-10 mx-auto rounded-full border border-border2 bg-surface2 flex items-center justify-center relative"
            >
                {/* Only the connection is announced as it changes; the counts
                    are there to read, not called out on every answer. */}
                <span className="sr-only" role="status">{state}</span>
                <span className="sr-only">{summary.slice(state.length + 3)}</span>
                <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-reeGreen' : 'bg-reeAmber'} ${!isOnline ? 'animate-pulse' : ''}`} />
                {pending > 0 && (
                    <span aria-hidden="true" className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-reeAmber text-xs font-bold tabular-nums text-bg flex items-center justify-center">
                        {pending > 99 ? '99+' : pending}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className="rounded-[var(--radius-lg)] border border-border2 bg-surface2/40 px-3 py-2.5 flex flex-col gap-2 tabular-nums">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2" role="status">
                    <span aria-hidden="true" className={`w-2 h-2 rounded-full ${isOnline ? 'bg-reeGreen' : 'bg-reeAmber animate-pulse'}`} />
                    <span className="text-xs font-semibold uppercase tracking-wider text-textMain">
                        {state}
                    </span>
                </div>
                {pending > 0 && (
                    <span className="text-xs font-semibold text-reeAmber-text" title="Answers and changes waiting to upload">
                        {pending} waiting to sync
                    </span>
                )}
            </div>

            <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted2 truncate">
                    {ready ? `${total} saved for offline · ${relTime(meta?.fetchedAt)}` : 'No offline pack yet'}
                </span>
                <button
                    onClick={refresh}
                    disabled={!isOnline || isRefreshing}
                    title={isOnline ? 'Download / refresh offline questions' : 'Connect to download'}
                    // Measured 64x23px at 360px — below the 44x44 touch minimum.
                    // pointer-coarse only (same pattern as the shared Button
                    // primitive's `icon` size) so this compact status strip
                    // doesn't visually bloat on desktop mouse use, but still
                    // clears the target size on the touch devices this actually
                    // matters for.
                    className={`shrink-0 px-2.5 py-1 pointer-coarse:px-4 pointer-coarse:min-h-11 rounded-lg border text-xs font-semibold transition-colors ${
                        !isOnline || isRefreshing
                            ? 'opacity-40 cursor-not-allowed border-border2 text-muted'
                            // On the card colour, where blue text is held to 4.5:1: on
                            // this tinted strip it read 4.2-4.3:1 (organs, math).
                            : 'cursor-pointer bg-surface border-reeBlue/40 text-reeBlue-text hover:border-reeBlue'
                    }`}
                >
                    {isRefreshing ? 'Syncing…' : ready ? 'Refresh' : 'Download'}
                </button>
            </div>

            {issues > 0 && <Suspense fallback={null}><SyncIssues /></Suspense>}
        </div>
    );
}
