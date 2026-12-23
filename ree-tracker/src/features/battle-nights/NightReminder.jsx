// For someone who is in: how not to miss the night. The phone's own calendar
// works everywhere. A push needs a browser that can take one, and some phones
// can't reach Google's push service at all, so the calendar comes first and is
// what a failed push points to.
import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import toast from 'react-hot-toast';
import { NIGHT_REMINDER_LATEST_MS } from '@ree/shared/battleNights';
import { Button } from '../../components/ui';
import { Bell, CalendarDays } from '../../components/ui/icons';
import { reportError } from '../../services/appHealth';
import { enableWebPush, isPushServiceError, webFailureText, webPushOn, webPushSupport } from '../../services/webPush';
import { downloadBlob } from '../exam-export/deliver';
import { googleCalendarUrl, nightIcs } from './nightCalendar';

// These open a calendar file in their own Calendar; elsewhere Google's opens.
const takesFile = () => /iPad|iPhone|iPod|Macintosh/.test(navigator.userAgent);

export default function NightReminder({ night, now }) {
  const [on, setOn] = useState(webPushOn);
  const [busy, setBusy] = useState(false);
  // Later than this, the hourly job may already have passed.
  const inTime = Date.parse(night.startsAt) - now >= NIGHT_REMINDER_LATEST_MS;
  const canPush = !Capacitor.isNativePlatform() && webPushSupport() === 'ready' && inTime;

  const remind = async () => {
    setBusy(true);
    try {
      const { ok, reason } = await enableWebPush();
      if (ok) {
        setOn(true);
        toast.success('We’ll remind you about an hour before. You’ll also hear when a new exam is posted.');
      } else {
        toast(reason === 'blocked' ? 'Notifications are blocked for this site. Add it to your calendar instead.' : 'This browser can’t show reminders. Add it to your calendar instead.');
      }
    } catch (err) {
      reportError(err); // Admin › App health
      toast.error(isPushServiceError(err) ? 'Your phone couldn’t reach Google’s push service. Add it to your calendar instead.' : webFailureText(err));
    } finally {
      setBusy(false);
    }
  };

  const calendar = <><CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" /> Add to calendar</>;
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border2/60 pt-3">
      <p className="text-sm text-muted2 w-full">{canPush && on ? 'This device will remind you about an hour before.' : 'You’re in. Don’t miss it:'}</p>
      {takesFile()
        ? <Button size="sm" variant="secondary" onClick={() => downloadBlob(new Blob([nightIcs(night)], { type: 'text/calendar' }), 'battle-night.ics')}>{calendar}</Button>
        : <Button size="sm" variant="secondary" as="a" href={googleCalendarUrl(night)} target="_blank" rel="noopener noreferrer">{calendar}</Button>}
      {canPush && !on && (
        <Button size="sm" variant="ghost" onClick={remind} loading={busy} disabled={busy}><Bell size={16} strokeWidth={1.75} aria-hidden="true" /> Remind me</Button>
      )}
    </div>
  );
}
