// A picture the API serves, asked for at the app's own address: Vercel passes it
// on (vercel.json). The Android app's pages aren't on that site, so it asks the
// API itself. Its shell puts `Capacitor` on the page; importing the library for
// this would add 8 kB to everyone's first download.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
export const apiAsset = (path) => (window.Capacitor?.isNativePlatform?.() ? `${BACKEND_URL}/api${path}` : path);
