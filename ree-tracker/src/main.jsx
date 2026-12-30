import React from 'react';
import ReactDOM from 'react-dom/client';
import toast from 'react-hot-toast';
import App from './App';
import './styles/index.css';
import { wakeBackend } from './services/wakeBackend';
import { startConnectionWatch } from './services/connection';
import { startUpdateWatch, onNewVersionReady } from './services/appUpdate';
import { startAppHealth } from './services/appHealth';
import { startInstallWatch } from './services/installPrompt';
import { recoverFromChunkFailure } from './services/chunkRecovery';
import { apiRequest } from './services/dbQueries';
import { auth } from './config/firebaseDb';
import { onAuthStateChanged } from 'firebase/auth';

// PWA Service Worker Registration
import { registerSW } from 'virtual:pwa-register';

// Start the backend's boot now, while sign-in loads (services/wakeBackend).
wakeBackend();
// Come back from a dropped connection or a sleeping server without a reload
// (services/connection): fetch again when the server answers, and wake it
// when the app returns after a long time away.
startConnectionWatch({ wake: wakeBackend });
// The browser offers to install the app once, early: keep it for the end of a session.
startInstallWatch();
// Admin > App health: this device's version, and errors nothing else caught.
startAppHealth({ request: apiRequest, whenSignedIn: (fn) => onAuthStateChanged(auth, (user) => { if (user) fn(); }) });

// A screen's code that can't be loaded: a chunk from an older version, gone after a
// deploy, or a request that failed. The page has to reload to get past it. Left
// unprevented, so if the reload doesn't come the screen still says what happened.
window.addEventListener('vite:preloadError', (event) => { recoverFromChunkFailure(event.payload); });

// A toast with Reload, not a blocking confirm(): the dialog stopped whatever
// the learner was doing (mid-question, mid-exam) to ask. The reload also
// happens by itself at the next safe moment (services/appUpdate). It goes after
// 10 s: left up, it would follow the learner into a session.
const offerReload = () => {
  toast((t) => (
    <span className="flex items-center gap-3">
      REE.ai has been updated.
      <button
        type="button"
        className="touch-target px-3 py-1.5 rounded-[var(--radius-default)] bg-surface2 border border-border text-textMain text-sm font-medium cursor-pointer"
        onClick={() => { toast.dismiss(t.id); window.location.reload(); }}
      >
        Reload
      </button>
    </span>
  ), { id: 'app-update', duration: 10_000 });
};

// A new deployment's service worker takes over as soon as it installs
// (registerType 'autoUpdate'); the page moves onto it at a safe moment.
registerSW({
  onNeedReload: onNewVersionReady,
  onRegisteredSW(_url, registration) {
    startUpdateWatch({ registration, notify: offerReload });
  },
  onOfflineReady() {
    console.log('REE.ai is ready to work offline.');
  },
});

// Ask the browser to persist storage so the offline question pack + sync queue
// (IndexedDB) aren't evicted under storage pressure — matters most on iOS/Safari,
// which can otherwise clear IndexedDB after inactivity. Best-effort, one-time.
if (navigator.storage?.persist) {
  Promise.resolve(navigator.storage.persisted?.())
    .then((already) => { if (!already) return navigator.storage.persist(); })
    .catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);