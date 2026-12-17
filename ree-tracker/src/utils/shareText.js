// Sending a link out of the app: a phone's share sheet (Messenger, SMS, …),
// else the clipboard. The address is always the live site's, so a link made in
// the Android app or on a preview deploy opens for whoever gets it.
export const APP_URL = import.meta.env.VITE_PUBLIC_APP_URL || 'https://ree-tracker.vercel.app';

export const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

/** 'shared', 'copied', 'closed' (the share sheet was dismissed) or 'failed'. */
export async function shareText({ title, text }) {
  if (canShare()) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'closed';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
