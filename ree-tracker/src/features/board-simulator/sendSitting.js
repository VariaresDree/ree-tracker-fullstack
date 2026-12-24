// Sends a finished mock to the server, or keeps it in the outbox until it can be sent.
import toast from 'react-hot-toast';
import { finalizeExamSession, getAnalyticsProfile, syncTelemetryBatch } from '../../services/dbQueries';
import { normalizeMicroTopics } from '../../services/analyticsSync';
import { useStore } from '../../store/useStore';

/**
 * Its answers, then (`shouldFinalize`) the closing of the sitting, which grades it on the
 * SERVER from its recorded attempts. Queued in that order when deferred; a 409 means the
 * attempts have not landed yet and retries.
 */
export async function sendSitting({ uid, sessionId, subject, attemptsPayload, examMeta, shouldFinalize, isOnline, setStats }) {
  // A fully self-describing telemetry batch — carries its own sessionId,
  // BOARD_SIM mode, subject, and deterministic clientAttemptIds, so it
  // replays exactly-once even hours later.
  const bulkBody = { sessionId, targetSubject: subject, mode: 'BOARD_SIM', attempts: attemptsPayload };
  // Deferred (offline / circuit-breaker) submits are tagged offline so
  // the server flags the rows and logs any client/server grading
  // discrepancy when it re-grades on sync.
  const offlineBulkBody = { ...bulkBody, attempts: attemptsPayload.map((a) => ({ ...a, offline: true })) };
  const finalizePath = `/api/exams/sessions/${encodeURIComponent(sessionId)}/finalize`;
  const queueFinalize = () => { if (shouldFinalize) useStore.getState().queuePendingWrite(finalizePath, 'POST', examMeta); };

  if (isOnline) {
      try {
          await syncTelemetryBatch(uid, sessionId, subject, 'BOARD_SIM', attemptsPayload);
          const freshProfile = await getAnalyticsProfile(uid);
          if (freshProfile?.data) {
              setStats({
                  ...useStore.getState().stats,
                  ...freshProfile.data.profile,
                  activityCalendar: freshProfile.data.activityCalendar,
                  // normalizeMicroTopics, not the raw server shape.
                  // The server sends totalAttempts/correctHits/
                  // totalTimeSecs keyed by `Subject_Subtopic`; the
                  // client reads attempts/correct/totalTime keyed by
                  // subtopic. Writing the raw shape straight into
                  // stats made "Global accuracy" render 0% and blanked
                  // every heatmap tile immediately after finishing an
                  // exam, and mergeServerIntoStats then treated the
                  // unmatched keys as local-only and kept them forever.
                  microTopics: normalizeMicroTopics(freshProfile.data.microTopics, useStore.getState().dynamicTOS),
                  matrix: freshProfile.data.matrix
              });
          }
          if (shouldFinalize) {
              try {
                  await finalizeExamSession(sessionId, examMeta);
              } catch {
                  queueFinalize();
              }
          }
      } catch (syncError) {
          console.warn("Cloud Sync Failed", syncError);
          // EVERY failure defers to the durable outbox — not just the
          // [OFFLINE] sentinel. The old else-branch merely showed a
          // toast, so a 500/401/parse error dropped the whole exam's
          // telemetry on the floor: the draft was already deleted and
          // attemptsPayload was a local const that got collected.
          // queuePendingWrite is IndexedDB-backed, so a queued batch
          // survives a reload and replays with its original
          // clientAttemptIds (exactly-once on the server).
          useStore.getState().queuePendingWrite('/api/analytics/telemetry-bulk', 'POST', offlineBulkBody);
          queueFinalize();
          if (syncError?.message === '[OFFLINE]') {
              toast('Offline — exam queued; your results will sync when you reconnect.');
          } else {
              toast('Not synced yet — exam saved and queued; it will retry automatically.');
          }
      }
  } else {
      // Fully offline mock exam — defer the batch with its correct
      // session + mode so it lands exactly like an online submit later.
      useStore.getState().queuePendingWrite('/api/analytics/telemetry-bulk', 'POST', offlineBulkBody);
      queueFinalize();
      toast('Offline — exam saved on this device; your results will sync when you reconnect.');
  }
}
