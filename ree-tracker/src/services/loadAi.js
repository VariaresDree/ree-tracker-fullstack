// The AI requests' code, loaded with the first one: most sessions never ask.
import { loadQuietly } from './chunkRecovery';

export const loadAi = () => loadQuietly(() => import('./geminiApi')).catch(() => {
  throw new Error('The AI couldn’t be loaded. Check your connection, then reload the page.');
});
