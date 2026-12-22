// src/utils/time.js
//
// The ways the app writes a length of time. There were seven formatters
// across the pages (two clock styles, three "1h 02m" styles, one that wrote
// "0m 42s"), so the same 42 seconds read differently from screen to screen.
//
//   formatClock     a running clock or a per-item time: "2:24", "1:02:05";
//                   { pad: true } gives the exam timer's "02:24".
//   formatDuration  how long something took: "42s", "2m 05s", "1h 02m".
//   formatMinutes   study time kept in minutes: "0 min", "23 min", "1h 02m".
//   formatTimeOfDay when something will happen today: "3:42 PM".

/** "2:24" or "1:02:05"; with { pad: true }, "02:24". */
export function formatClock(secs, { pad = false } = {}) {
  const s = Math.max(0, Math.round(secs || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${r}`;
  return `${pad ? String(m).padStart(2, '0') : m}:${r}`;
}

/** An instant (epoch ms or Date) as a time of day in the device's locale: "3:42 PM". */
export function formatTimeOfDay(at) {
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Minutes of study: 0 → "0 min", 23 → "23 min", 62 → "1h 02m". */
export function formatMinutes(minutes) {
  const m = Math.max(0, Math.round(minutes || 0));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

/** 42 → "42s", 125 → "2m 05s", 3725 → "1h 02m". */
export function formatDuration(secs) {
  const s = Math.max(0, Math.round(secs || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}
