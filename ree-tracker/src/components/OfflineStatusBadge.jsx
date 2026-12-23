// src/components/OfflineStatusBadge.jsx
// Settings › Offline and storage: the connection and what's saved on the device.
//   • online / reconnecting / offline: "Reconnecting…" when the device is
//     online but the server isn't answering (it's waking up, or the network
//     blipped); it clears by itself when the server answers,
//   • how many questions are saved for offline sessions, and how old they are,
//   • answers and changes still waiting to upload, and any the server refused,
//   • a one-tap "Download" to (re)build the offline pack.
import { useConnectionState, usePendingCount } from '../hooks/useConnectionNotice';
import { useOfflinePack } from '../hooks/useOfflinePack';
import { useStore } from '../store/useStore';
import { Suspense, lazy } from 'react';
import { Cloud, CloudOff, RefreshCw } from './ui/icons';
// Loaded only when a write has failed for good: most sessions never need it.
// The service worker precaches it, so it still opens offline, where failed
// writes show up.
const SyncIssues = lazy(() => import('./SyncIssues'));

const STATE_ICON = { Online: Cloud, Offline: CloudOff };

const relTime = (ts) => {
    if (!ts) return 'never';
    const mins = Math.floor((Date.now() - ts) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
};

export default function OfflineStatusBadge() {
    const state = useConnectionState();
    const isOnline = state === 'Online';
    const StateIcon = STATE_ICON[state] || RefreshCw;
    const { meta, isRefreshing, refresh } = useOfflinePack();
    const pending = usePendingCount(isOnline);
    const issues = useStore((s) => s.deadLetters?.length || 0);
    const total = meta?.total || 0;
    const ready = total > 0;

    return (
        <div className="rounded-[var(--radius-lg)] border border-border2 bg-surface2/40 px-3 py-2.5 flex flex-col gap-2 tabular-nums">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2" role="status">
                    <StateIcon size={16} strokeWidth={1.75} aria-hidden="true" className={isOnline ? 'text-success' : 'text-reeAmber-text'} />
                    <span className="text-sm font-semibold text-textMain">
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
