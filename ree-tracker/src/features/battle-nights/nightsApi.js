// Battle nights on the server (backend routes/battleNightRoutes.js). A slow
// timeout, because opening the lobby may be what wakes the server.
import { apiRequest } from '../../services/dbQueries';

const SLOW = 60_000;
const BASE = '/api/battles/nights';
const one = (id) => `${BASE}/${encodeURIComponent(id)}`;
const call = (path, method = 'GET', body = null) => apiRequest(path, method, body, { timeoutMs: SLOW });

/** The nights still to come (or on now), soonest first: { items, serverNow }. */
export const listNights = () => call(BASE);
/** One night: { night, serverNow }. 404 when it was removed. */
export const getNight = (id) => call(one(id));
export const signUp = (id, going) => call(`${one(id)}/signup`, 'POST', { going });
/** Tonight's battle, opened by whoever asks first: { battleId }. */
export const enterNight = (id) => call(`${one(id)}/enter`, 'POST');
/** The last date's questions, those this learner hasn't answered since: { questions }. */
export const lastQuestions = (id) => call(`${one(id)}/last`);
/** `night`: { config, timeLimitSecs, startsAt, weekly }. A new one when `id` is null. */
export const saveNight = (id, night) => call(id ? one(id) : BASE, id ? 'PUT' : 'POST', night);
export const removeNight = (id) => call(one(id), 'DELETE');
