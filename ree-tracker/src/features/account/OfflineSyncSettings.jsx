// src/features/account/OfflineSyncSettings.jsx
//
// Offline & sync: the offline question pack (download / refresh, sync issues),
// whether it downloads by itself, the cloud-backup status, and "Restore from
// cloud backup". The one place for all of it: the shell only says when
// something is wrong (components/ConnectionNotice).
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../store/useStore';
import { syncDashboardStats } from '../../services/analyticsSync';
import { useOfflinePack } from '../../hooks/useOfflinePack';
import { getPackSize, getPackSizeName } from '../../services/offlinePack';
import OfflineStatusBadge from '../../components/OfflineStatusBadge';
import StorageSettings from './StorageSettings';
import { Button, Modal, SegmentedControl, StatusPill, Switch } from '../../components/ui';
import { Cloud } from '../../components/ui/icons';

const STATUS = {
  synced: { tone: 'success', label: 'Backed up', detail: 'All progress is backed up.' },
  syncing: { tone: 'signal', label: 'Syncing…', detail: 'Sending your latest answers…' },
  offline_queued: { tone: 'amber', label: 'Waiting to sync', detail: 'Your answers are safe on this device and will sync by themselves.' },
};
const NOT_SAVED = { tone: 'amber', label: 'Not backed up yet', detail: 'Your answers are safe on this device. The app is trying again by itself.' };
const REFUSED = { tone: 'danger', label: 'Not backed up', detail: 'The server didn’t accept some of it. It is still on this device, listed above.' };

export default function OfflineSyncSettings() {
  const { currentUser } = useAuth();
  const syncStatus = useStore((s) => s.syncStatus);
  const refused = useStore((s) => !!s.deadLetters?.length);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const { meta, isRefreshing, auto, setAuto, choosePackSize } = useOfflinePack();
  const [packSize, setPackSize] = useState(getPackSizeName);
  const notThatSizeYet = meta?.exists && !isRefreshing && meta.perSubject !== getPackSize();
  const choosePack = (name) => { setPackSize(name); choosePackSize(name); };
  const status = STATUS[syncStatus] || (refused ? REFUSED : NOT_SAVED);

  const restore = async () => {
    setConfirmRestore(false);
    const toastId = toast.loading('Bringing in your cloud progress…');
    try {
      const restored = await syncDashboardStats(currentUser.uid);
      if (restored) toast.success('Cloud progress merged into this device.', { id: toastId });
      else toast.error('No cloud backup found for this account.', { id: toastId });
    } catch {
      toast.error('Couldn’t reach the cloud backup — try again when you’re online.', { id: toastId });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-medium text-textMain mb-1">Offline question pack</p>
        <p className="text-xs text-muted2 mb-3">Questions saved on this device so you can practise without a connection.</p>
        <OfflineStatusBadge />
        <div className="mt-3 flex flex-col gap-1.5 min-w-0">
          <span className="text-label">Questions to keep</span>
          <SegmentedControl
            label="Questions to keep"
            value={packSize}
            onChange={choosePack}
            options={[
              { value: 'standard', label: 'Standard', hint: '400 a subject, about 2 MB' },
              { value: 'large', label: 'Large', hint: '2,000 a subject, about 10 MB' },
            ]}
          />
          {notThatSizeYet && (
            <p role="status" className="text-xs text-muted2">Not downloaded yet. {auto ? 'It downloads the next time you open the app online, or tap Refresh.' : 'Tap Refresh to download it.'}</p>
          )}
        </div>
        <div className="mt-4">
          <Switch
            label="Download questions automatically"
            hint="Refreshes the saved questions about once a day. Turn it off to save mobile data; Refresh still works. Your answers always save by themselves."
            on={auto}
            onChange={setAuto}
          />
        </div>
      </div>

      <div className="border-t border-border2/60 pt-5 flex flex-col gap-3">
        <p className="text-sm font-medium text-textMain flex items-center gap-2">
          <Cloud size={16} strokeWidth={1.75} aria-hidden="true" className="text-[var(--accent-signal)]" /> Cloud backup
        </p>
        <div className="flex items-center gap-3 flex-wrap">
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          <span className="text-xs text-muted2">{status.detail}</span>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setConfirmRestore(true)} className="self-start -ml-2 text-muted hover:text-textMain">
          Merge from cloud backup…
        </Button>
      </div>

      <div className="border-t border-border2/60 pt-5">
        <StorageSettings />
      </div>

      <Modal
        open={confirmRestore}
        onClose={() => setConfirmRestore(false)}
        icon={Cloud}
        title="Merge your cloud progress?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRestore(false)}>Cancel</Button>
            <Button onClick={restore}>Merge</Button>
          </>
        }
      >
        {/* It merges (syncDashboardStats → mergeServerIntoStats): the copy said
            it replaced the device's progress, which it never did. */}
        <p className="text-sm text-muted2">Your progress saved in the cloud is merged into this device. Answers on this device that haven’t synced yet are kept.</p>
      </Modal>
    </div>
  );
}
