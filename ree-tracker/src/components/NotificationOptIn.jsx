// Contextual, ethical notification opt-in.
//
// Shown ONCE, only after the user has completed a session (endSession flips the
// transient `optInEligible` flag) — never on a cold load, which is where cold
// permission prompts get permanently denied. The permission request runs
// strictly inside the explicit "Enable" click handler.
//
// Platform behavior:
//   • Native (Capacitor): applyDailyReminder, from the server or the device.
//   • A browser that can: signs it up for Web Push (services/webReminder), the
//     same as Settings › Alerts and privacy. It also gets the push a new assigned
//     exam sends.
//   • iOS in a browser tab: no push there, so it explains Add to Home Screen.
//   • Any other browser has nothing to turn on, so nothing shows.
// Until 2026-12-17 the browser's button only asked for permission and said the
// reminder was the phone app's, so no browser was ever signed up from here.
//
// Placement: every session ends on a results screen (Practice's summary, a
// mock board's or the Gauntlet's results), and a floating card there covered
// the screen's last buttons on a phone. So each results screen renders an
// `inline` copy as a card in the page, and while any inline copy is mounted
// the app-wide floating copy stays hidden. Elsewhere it floats as before.
import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { Button } from './ui';
import { Bell, X } from './ui/icons';
import { useNotificationSlice } from '../store/slices';
import { applyDailyReminder } from '../services/reminderPrefs';
import { owesOptIn } from '../services/optInRound';
import { webPushOn, webPushSupport } from '../services/webPush';
import { formatHour, turnOnWebReminder } from '../services/webReminder';
import { dailyPracticeEvent } from '../services/dailyCalendar';
import { useStore } from '../store/useStore';
import AddToCalendar from './AddToCalendar';

// How many inline copies are mounted (a results screen hosting the offer).
let inlineHosts = 0;
const hostListeners = new Set();
const subscribeHosts = (listener) => {
  hostListeners.add(listener);
  return () => hostListeners.delete(listener);
};
const countHosts = () => inlineHosts;
function registerInlineHost() {
  inlineHosts += 1;
  hostListeners.forEach((l) => l());
  return () => {
    inlineHosts -= 1;
    hostListeners.forEach((l) => l());
  };
}

export default function NotificationOptIn({ inline = false }) {
  const { notifications, optInEligible, setNotificationPrefs, markOptInPrompted } = useNotificationSlice();
  const [busy, setBusy] = useState(false);
  // This phone can't reach Google's push service: trying again won't help, its calendar will.
  const [toCalendar, setToCalendar] = useState(false);
  const examDate = useStore((s) => s.stats?.examDate);
  const hostedInline = useSyncExternalStore(subscribeHosts, countHosts) > 0;

  // Layout effect: register before paint, so the floating copy never flashes
  // over a results screen for a frame.
  useLayoutEffect(() => (inline ? registerInlineHost() : undefined), [inline]);

  if (!optInEligible || !owesOptIn(notifications)) return null;
  if (!inline && hostedInline) return null;

  const isNative = Capacitor.isNativePlatform();
  const web = isNative ? null : webPushSupport();
  const iosNeedsInstall = web === 'ios-home-screen';
  if (!isNative && !iosNeedsInstall && (web !== 'ready' || webPushOn())) return null;

  const dismiss = () => markOptInPrompted();

  const enable = async () => {
    setBusy(true);
    try {
      if (!isNative) {
        const { ok, refused, hour, message, pushHelp } = await turnOnWebReminder(notifications.reminderHour);
        if (pushHelp) { setToCalendar(true); return; }
        if (ok) {
          setNotificationPrefs({ enabled: true, dailyReminderEnabled: true, reminderHour: hour });
          toast.success(message);
        } else {
          (refused ? toast : toast.error)(message);
          // The server or the push service didn't answer: the offer stays, to try again.
          if (!refused) return;
        }
        markOptInPrompted();
        return;
      }
      // From the server when this phone gets pushes, otherwise on the device;
      // never both (services/reminderPrefs).
      const { ok } = await applyDailyReminder({
        on: true,
        hour: notifications.reminderHour,
        minute: notifications.reminderMinute,
      });
      if (ok) {
        setNotificationPrefs({ enabled: true, dailyReminderEnabled: true });
        toast.success('Daily reminder set — change the time anytime in Settings.');
      } else {
        toast('Notifications are off in your system settings.');
      }
      markOptInPrompted();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={inline
      ? 'animate-in fade-in'
      : 'fixed z-[60] left-4 right-4 bottom-[calc(var(--bottom-bar-h,0px)+var(--fab-space,0px)+0.75rem)] md:left-auto md:right-6 md:bottom-[calc(1.5rem+var(--fab-space,0px))] md:max-w-sm animate-in fade-in slide-in-from-bottom-4'}
    >
      <div className="bg-surface border border-border2 rounded-[var(--radius-lg)] elevate-3 p-4">
        <div className="flex items-start gap-3">
          <div className="shrink-0 mt-0.5 text-[var(--accent-text)]">
            <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-textMain">Keep your streak alive?</p>
            <p className="text-xs text-muted2 mt-1">
              {toCalendar
                ? 'Your phone couldn’t reach Google’s push service. Your own calendar can remind you every day instead.'
                : iosNeedsInstall
                ? 'On iPhone and iPad, add REE.ai to your Home Screen first (Share → Add to Home Screen). Open it from there, then turn reminders on in Settings.'
                : `A daily nudge at ${formatHour(notifications.reminderHour ?? 19)} with what’s due, and a note when your reviewer posts an exam. Change the time in Settings.`}
            </p>
            <div className="flex items-center gap-2 mt-3">
              {toCalendar ? (
                <>
                  <AddToCalendar event={dailyPracticeEvent({ hour: notifications.reminderHour ?? 19, examDate })} file="daily-practice.ics" variant="primary" onClickCapture={() => setTimeout(dismiss, 0)} />
                  <Button size="sm" variant="ghost" onClick={dismiss}>Not now</Button>
                </>
              ) : iosNeedsInstall ? (
                <Button size="sm" variant="secondary" onClick={dismiss}>Got it</Button>
              ) : (
                <>
                  <Button size="sm" onClick={enable} disabled={busy}>{busy ? 'Turning on…' : 'Turn on reminders'}</Button>
                  <Button size="sm" variant="ghost" onClick={dismiss} disabled={busy}>Not now</Button>
                </>
              )}
            </div>
          </div>
          <button
            onClick={dismiss}
            aria-label="Dismiss"
            className="touch-target shrink-0 p-1 -mt-1 -mr-1 text-muted hover:text-textMain rounded cursor-pointer"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
