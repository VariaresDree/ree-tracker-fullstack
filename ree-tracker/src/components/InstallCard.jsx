// After a finished session: offer to put REE.ai on the Home Screen. One tap
// where the browser offers it (services/installPrompt); an iPhone or iPad has
// no such offer, so it gets the steps. Asked until answered, then never again
// on this device. One ask at a time: it waits while the reminder offer
// (NotificationOptIn) is on the same screen.
import { useState, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { Button, Card } from './ui';
import { Download } from './ui/icons';
import { useNotificationSlice } from '../store/slices';
import { dismissInstall, install, installDismissed, installOffered, subscribeInstall } from '../services/installPrompt';
import { owesOptIn } from '../services/optInRound';
import { isIos, isStandalone, webPushOn, webPushSupport } from '../services/webPush';

/** Whether NotificationOptIn has something to show here. */
const remindersOffered = ({ optInEligible, notifications }) => {
  if (!optInEligible || !owesOptIn(notifications)) return false;
  const web = webPushSupport();
  return web === 'ios-home-screen' || (web === 'ready' && !webPushOn());
};

export default function InstallCard() {
  const offered = useSyncExternalStore(subscribeInstall, installOffered);
  const reminders = remindersOffered(useNotificationSlice());
  const [answered, setAnswered] = useState(installDismissed);

  const ios = isIos();
  if (answered || reminders || isStandalone() || Capacitor.isNativePlatform() || !(offered || ios)) return null;

  const dismiss = () => { dismissInstall(); setAnswered(true); };
  const add = async () => {
    if (await install()) toast.success('REE.ai is on its way to your device.');
    else dismiss();
  };

  return (
    <Card as="section" padding="md" aria-labelledby="install-title" className="flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <Download size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--accent-text)]" />
        <div className="min-w-0">
          <p id="install-title" className="text-sm font-medium text-textMain">Keep REE.ai one tap away</p>
          <p className="text-sm text-muted2">
            {ios
              ? 'Tap Share, then Add to Home Screen. It opens full screen and works offline, and reminders work from there.'
              : 'Install it to open it full screen and use it offline. No app store needed.'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {!ios && <Button size="sm" variant="secondary" onClick={add}>Install</Button>}
        <Button size="sm" variant={ios ? 'secondary' : 'ghost'} onClick={dismiss}>{ios ? 'Got it' : 'Not now'}</Button>
      </div>
    </Card>
  );
}
