// src/features/rankings/rankingsApi.js
//
// The Rankings page's requests (backend routes/rankingsRoutes.js). Every GET
// names today's Manila day (day=), as fetchPaginatedLeaderboard does
// (services/dbQueries.js). The server ignores it, and the service worker does
// not cache /api/rankings (its user-data rule covers /api/leaderboard, not this
// path), so it is harmless here: it only keeps each day's addresses distinct,
// in step with the leaderboard requests.
import { todayManila } from '@ree/shared';
import { apiRequest } from '../../services/dbQueries';

const BASE = '/api/rankings';
const withDay = (path, params = {}) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') qs.set(k, String(v));
  qs.set('day', todayManila());
  return `${BASE}${path}?${qs}`;
};

/** { items, nextCursor, me, provisional, presence, stale }: one page of the overall list. */
export const fetchOverall = (cursor = null) => apiRequest(withDay('/overall', { limit: 50, cursor }));

/** { items, me, presence }: this Manila week's list. */
export const fetchWeek = () => apiRequest(withDay('/week'));

/** { items: [{ id, title, sectionName, takers, visible, closed }] }: the exams that have a ranking. */
export const fetchExamPicker = () => apiRequest(withDay('/exams'));

/** { exam, stats, items, me }, or { hidden: true } while this learner has no finished first try. */
export async function fetchExamRanking(id) {
  try {
    return await apiRequest(withDay(`/exams/${encodeURIComponent(id)}`));
  } catch (err) {
    if (err?.status === 403) return { hidden: true };
    throw err;
  }
}

/** Tells the server this learner is here. Fire and forget: a missed beat costs nothing. */
export const sendHeartbeat = async () => {
  try {
    return await apiRequest('/api/presence', 'POST', null);
  } catch {
    return null;
  }
};
