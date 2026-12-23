// The browser's offer to install the app (Chrome, Edge and Samsung Internet).
// It comes once, soon after the page opens, so it is kept here until a finished
// session asks (components/InstallCard). Part of the first download: small.
const DISMISSED_KEY = 'ree:install-dismissed';

let offer = null;
const listeners = new Set();
const hold = (event) => {
  offer = event;
  listeners.forEach((l) => l());
};

export const installOffered = () => !!offer;
export const subscribeInstall = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** "Not now", kept on this device. */
export const installDismissed = () => { try { return !!localStorage.getItem(DISMISSED_KEY); } catch { return false; } };
export const dismissInstall = () => {
  try { localStorage.setItem(DISMISSED_KEY, '1'); } catch { /* asked again next time */ }
  hold(null);
};

export function startInstallWatch() {
  window.addEventListener('beforeinstallprompt', (event) => {
    if (installDismissed()) return; // the browser's own way of offering stays
    event.preventDefault();
    hold(event);
  });
  window.addEventListener('appinstalled', () => hold(null));
}

/** Show the browser's install question, from a tap. Whether they said yes. */
export async function install() {
  const event = offer;
  if (!event) return false;
  hold(null);
  await event.prompt();
  return (await event.userChoice).outcome === 'accepted';
}
