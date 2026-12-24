// src/store/useStore.js
import { OPT_IN_ROUND, owesOptIn } from '../services/optInRound';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { get, set, del } from 'idb-keyval';
import { auth } from '../config/firebaseDb';
import { TOS as fallbackTOS } from '../config/constants';
import { updateCommandParameters, apiRequest } from '../services/dbQueries';
import { clearedAnalytics } from '../services/clearedAnalytics';
import { trackSave } from '../services/answerSaves';
import { dropLegacyLedger } from '../services/simulationLedger';
import { clearUserCaches } from '../services/userCache';
import {
  freshPomodoro, migratePomodoro, remainingSecs, resetForSignOut,
  startTimer, pauseTimer, resetTimer, skipTimer, completeTimer, setMode, setExamSection, setExamFullBoard, updateSettings,
  shadeDue, markShadeAlerted,
} from '../utils/pomodoroLogic';
import { applyTexture, applyTheme } from '../theme/applyAppearance';
import { OFFLINE_MIRROR_KEY, cancelDebouncedFlush, createSyncSlice, newId, recoverMirror, resetSyncRuntime } from './syncSlice';

// Focus blocks the timer logs are stamped with the account that ran them, as
// queued writes are: the owning clock sends only the signed-in account's
// (hooks/usePomodoroClock). Blocks already waiting keep their stamp; legacy
// unstamped ones are sent for whoever is signed in, as before.
function stampFocusLogs(before, after, ownerUid) {
  const logs = after.pendingFocusLogs || [];
  if (!ownerUid || logs === before?.pendingFocusLogs) return after;
  const known = new Set((before?.pendingFocusLogs || []).map((b) => b.clientId));
  if (logs.every((b) => known.has(b.clientId) || b.ownerUid !== undefined)) return after;
  return { ...after, pendingFocusLogs: logs.map((b) => (known.has(b.clientId) || b.ownerUid !== undefined ? b : { ...b, ownerUid })) };
}

// One timer transition: `fn(pomodoro, now)` from utils/pomodoroLogic, its new
// logs stamped. A transition that changes nothing changes no state.
function setPomodoro(set, fn) {
  set((state) => {
    const next = fn(state.pomodoro, Date.now());
    if (next === state.pomodoro) return state;
    return { pomodoro: stampFocusLogs(state.pomodoro, next, auth.currentUser?.uid || state.ownerUid || null) };
  });
}

// HIGH-PERFORMANCE ASYNC STORAGE ADAPTER
const idbStorage = {
  getItem: async (name) => {
    const value = await get(name);
    return value || null;
  },
  setItem: async (name, value) => await set(name, value),
  removeItem: async (name) => await del(name),
};

export const useStore = create(
  persist(
    (set, getStore) => ({
      
      // 1. MASTER ADMIN STATE
      isAdmin: false,
      setIsAdmin: (status) => set({ isAdmin: status }),

      // 🚀 RESTORED: DYNAMIC TOS STATE
      dynamicTOS: fallbackTOS,
      setDynamicTOS: (newTOS) => set({ dynamicTOS: newTOS }),

      // Feature flags (Phase 4.1): { [key]: { enabled, payload } }, fetched at
      // auth and persisted so offline sessions keep the last-known state.
      // Missing keys read as disabled.
      featureFlags: {},
      setFeatureFlags: (flags) => set({ featureFlags: flags || {} }),

      // 2. TELEMETRY & STATS SLICE
      stats: null,
      // The answer queue and its sending code: syncStatus, syncQueue,
      // pendingWrites, deadLetters and their actions (store/syncSlice.js).
      ...createSyncSlice(set, getStore),

      // Which account the persisted queues and stats belong to. Persisted.
      // The store lives under ONE IndexedDB key with no user scoping, so
      // without this a device where account A signed out holding un-synced
      // attempts would flush them under account B's token — A's answers landing
      // in B's analytics — and B would see A's streak/theta/heatmap until the
      // first server reconcile. Set on the first staged attempt; checked before
      // every flush; cleared by resetStore() on logout.
      ownerUid: null,

      // Session lifecycle — set by startSession() when the user enters a
      // quiz surface (Active Review / Board Sim / Gauntlet / Combat). The
      // sessionId rides every staged attempt so the backend can upsert the
      // ExamSession row before recording attempts (keystone FK fix).
      currentSessionId: null,
      currentSessionMode: null,   // 'ACTIVE_REVIEW' | 'BOARD_SIM' | 'GAUNTLET' | 'COMBAT' | 'BATTLE'
      currentSubject: null,        // 'Mathematics' | 'ESAS' | 'EE' | 'BLENDED'

      // Optimistic-then-reconcile contract: recordAttempt() updates `stats`
      // locally for instant UI, but every session end (Active Review endSession,
      // Board Sim submit) rehydrates from getAnalyticsProfile and calls setStats
      // with the server's canonical payload — a FULL replace, so client theta /
      // matrix can't drift from the server's authoritative recompute. The theta
      // formula itself lives once in utils/irtMath (client) mirroring the
      // backend's calculateUpdatedTheta; the server value always wins on reconcile.
      setStats: (newStats) => set({ stats: newStats }),

      // Start a new quiz session — call this when the surface mounts so the
      // sessionId, mode, and targetSubject are available to per-answer events.
      // Returns the generated sessionId so the surface can persist it locally
      // if it wants to (Simulator stores it on the session object for resume).
      // `sessionId` lets a multi-part sitting (the full PRC board's three
      // sections) keep ONE server session across parts; otherwise a fresh id.
      startSession: ({ mode, subject, sessionId: provided } = {}) => {
        const sessionId = provided || newId();
        set({
          currentSessionId: sessionId,
          currentSessionMode: mode || 'LEGACY',
          currentSubject: subject || 'BLENDED',
        });
        return sessionId;
      },

      // End the current session — flushes any pending debounced batch and
      // clears the session pointer. Safe to call when no session is active.
      endSession: async () => {
        cancelDebouncedFlush();
        const { syncQueue, flushQueueToCloud, currentSessionId: ending } = getStore();
        if (syncQueue.length > 0) await trackSave(flushQueueToCloud());
        // Another session can start while this one's last answers are saving:
        // its pointer isn't ours to clear. (With no session, the flush may have
        // made up an id, which has no mode.)
        const { currentSessionId, currentSessionMode } = getStore();
        if (currentSessionId === ending || !currentSessionMode) {
          set({ currentSessionId: null, currentSessionMode: null, currentSubject: null });
        }
        // Contextual notification opt-in: the user just finished a session, so
        // they've shown intent. Flip the transient eligibility flag (not
        // persisted) so NotificationOptIn can surface — but only if they haven't
        // already answered the prompt (`promptedForOptIn` is persisted).
        if (owesOptIn(getStore().notifications)) set({ optInEligible: true });
      },

      // SINGLE SOURCE OF TRUTH for the target board-exam date + daily quota.
      // Persists to the backend (User.examDate / User.dailyTarget) AND mirrors
      // the values into local `stats`, so every editor — Dashboard "Command
      // Parameters", Profile "Edit Identity Matrix", and the Strategic Planner —
      // can call this one action and stay in sync. Throws on failure so the
      // caller can surface a real error toast (no more false "write failure").
      // Also Getting started (`tourDone`), kept in the same settings row.
      saveExamConfig: async ({ examDate, dailyTarget, tourDone } = {}) => {
        const currentUser = auth.currentUser;
        if (!currentUser) throw new Error('Authentication required.');

        const payload = {};
        // null (or '') clears the date; the server accepts null. It used to be
        // dropped here, so a date once set could never be removed.
        if (examDate !== undefined) payload.examDate = examDate || null;
        if (dailyTarget !== undefined && dailyTarget !== null) payload.dailyTarget = Number(dailyTarget);
        if (tourDone !== undefined) payload.tourDone = !!tourDone;
        if (Object.keys(payload).length === 0) return { queued: false };

        // Offline, it's queued (the latest plan replaces an older queued one)
        // and shown at once, so first-run setup works on a weak connection.
        let queued = false;
        try {
          await updateCommandParameters(currentUser.uid, payload);
        } catch (err) {
          if (err?.message !== '[OFFLINE]') throw err;
          getStore().queuePendingWrite('/api/user/settings', 'PUT', payload, { supersede: true });
          queued = true;
        }

        const { tourDone: done, ...shown } = payload;
        if (done !== undefined) shown.tourDoneAt = done ? new Date().toISOString() : null;
        set((state) => ({ stats: { ...(state.stats || {}), ...shown } }));
        return { queued };
      },

      // Wipe every trace of the current account from the device. Profile.jsx
      // has always called this on logout and on account deletion — but the
      // action did not exist, so the call threw AFTER Firebase had already
      // signed the user out. Two visible consequences: a successful logout
      // reported "Log out failed", and nothing was ever cleared, so the next
      // account on the device inherited the previous user's stats and
      // un-synced queue.
      //
      // Deliberately synchronous-then-async: state is cleared first so no
      // subsequent flush can observe the old queue, then the IndexedDB record
      // and the localStorage mirror are removed.
      resetStore: async () => {
        resetSyncRuntime();
        set({
          ownerUid: null,
          stats: null,
          syncQueue: [],
          pendingWrites: [],
          deadLetters: [],
          syncStatus: 'synced',
          practiceHold: false,
          refreshOwed: false,
          isAdmin: false,
          currentSessionId: null,
          currentSessionMode: null,
          currentSubject: null,
          // The focus timer kept the signed-out account's running block and
          // its logged blocks still waiting to be sent, which the next
          // account's owner clock then sent under its own token. The lengths
          // and toggles are the device's and stay.
          pomodoro: resetForSignOut(getStore().pomodoro),
          pomodoroWidget: { ...getStore().pomodoroWidget, pinned: false, dismissed: false },
        });
        try { localStorage.removeItem(OFFLINE_MIRROR_KEY); } catch { /* best effort */ }
        try { await useStore.persist?.clearStorage?.(); } catch { /* best effort */ }
        // The pre-scoping mock ledger had no owner. Once its user has signed
        // out it can never be attributed, so it goes rather than surfacing for
        // whoever signs in next. Per-account ledgers stay (they are scoped).
        try { await dropLegacyLedger(); } catch { /* best effort */ }
        // Per-account lists cached on the device (outside scores…). Reads are
        // already uid-checked; this keeps them from outliving the session.
        try { await clearUserCaches(); } catch { /* best effort, like the ledger above */ }
      },

      purgeAnalytics: async () => {
        // apiRequest, not a bare fetch: this used to duplicate token fetch, URL
        // resolution and error parsing, and had no timeout or circuit-breaker
        // participation.
        const purged = await apiRequest('/api/analytics/purge', 'DELETE');
        // The exam plan is a setting (and the picture is the learner's), not analytics: the server keeps
        // User.examDate/dailyTarget, so the local copy keeps them too (the
        // form used to show a blank date after a purge).
        const { examDate = null, dailyTarget, avatar = null } = getStore().stats || {};
        // Reset to a clean baseline stats object instead of `null`. A null
        // stats traps Today on its skeleton until the page reloads, because
        // useDashboardStats reports `loading` while stats is null. Giving
        // the user a zeroed-out object lets them keep navigating; the next
        // dashboard fetch (or telemetry sync) will hydrate fresh numbers.
        set({
            stats: {
                ...clearedAnalytics(),
                // Other devices clear themselves when they see this (analyticsSync).
                // Kept here too, so this one doesn't clear answers made after it.
                analyticsResetAt: purged?.analyticsResetAt || null,
                examDate,
                avatar: purged && 'avatar' in purged ? purged.avatar : avatar, // one the deleted badges had earned goes too
                ...(dailyTarget ? { dailyTarget } : {}),
            },
            syncQueue: [],
            pendingWrites: [],
            deadLetters: [],
            syncStatus: 'synced',
        });
      },

      // 3. FOCUS TIMER SLICE — timestamp model (utils/pomodoroLogic).
      // Remaining time is DERIVED from `endsAt`, never ticked into the store,
      // so the timer survives sidebar unmounts, route changes, and reloads.
      // Focus time: what the focus blocks are for, when this one started, and
      // finished blocks waiting to be sent (hooks/usePomodoroClock).
      pomodoro: freshPomodoro(),
      // Settings, clamped. Only a new length for the current mode ends the
      // block in progress (what ran of a focus block is logged on the length
      // it ran at).
      updatePomodoro: (patch) => setPomodoro(set, (p, now) => updateSettings(p, patch, now)),
      setPomodoroSubject: (subject) => setPomodoro(set, (p, now) => updateSettings(p, { subject }, now)),
      // Sent (or queued) by the owning clock; dropped from the timer's list.
      clearFocusLogs: (clientIds) => set((state) => ({
        pomodoro: { ...state.pomodoro, pendingFocusLogs: (state.pomodoro.pendingFocusLogs || []).filter((b) => !clientIds.includes(b.clientId)) },
      })),
      startPomodoro: () => set((state) => ({
        pomodoro: startTimer(state.pomodoro, Date.now()),
        // A fresh start un-dismisses the floating widget.
        pomodoroWidget: { ...state.pomodoroWidget, dismissed: false },
      })),
      pausePomodoro: () => setPomodoro(set, (p, now) => pauseTimer(p, now)),
      resetPomodoro: () => setPomodoro(set, (p, now) => resetTimer(p, now)),
      skipPomodoro: () => setPomodoro(set, (p, now) => skipTimer(p, now)),
      // The block ran out (the owning clock calls this). Idempotent: nothing
      // happens unless the block is running and at zero, so two calls for one
      // ending move the timer on once.
      completePomodoro: () => setPomodoro(set, (p, now) => (p.isRunning && remainingSecs(p, now) === 0 ? completeTimer(p, now) : p)),
      // A paper-exam section reached its shading time (the owning clock calls
      // this). Idempotent: marks the section once, so the reminder fires once.
      markShadeReminded: () => setPomodoro(set, (p, now) => (shadeDue(p, now) ? markShadeAlerted(p) : p)),
      setPomodoroMode: (mode) => setPomodoro(set, (p, now) => setMode(p, mode, now)),
      setPomodoroExamSection: (section) => setPomodoro(set, (p, now) => setExamSection(p, section, now)),
      setPomodoroExamFullBoard: (on) => setPomodoro(set, (p) => setExamFullBoard(p, on)),

      // Floating timer widget: pin keeps it visible while paused; dismissed
      // hides it until the next start; x/y persist the dragged position.
      pomodoroWidget: { pinned: false, dismissed: false, x: null, y: null },
      setPomodoroWidget: (patch) => set((state) => ({ pomodoroWidget: { ...state.pomodoroWidget, ...patch } })),

      // 4. UI & UX STATE SLICE 
      isSidebarCollapsed: false,
      toggleSidebarCollapse: () => set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      setSidebarCollapsed: (isCollapsed) => set({ isSidebarCollapsed: isCollapsed }),
      theme: localStorage.getItem('ree-theme') || 'dark',
      setTheme: (newTheme) => {
        localStorage.setItem('ree-theme', newTheme);
        applyTheme(newTheme);
        set({ theme: newTheme });
      },
      // Plain background: the page in its flat colour, without the theme's
      // glow and texture. Kept in localStorage too, for the pre-paint script.
      plainBackground: localStorage.getItem('ree-texture') === 'off',
      setPlainBackground: (plain) => {
        localStorage.setItem('ree-texture', plain ? 'off' : 'on');
        applyTexture(plain);
        set({ plainBackground: !!plain });
      },

      // 5. NOTIFICATIONS SLICE — prefs for local + in-page notifications.
      // `enabled` gates the in-page Pomodoro "session over" system notification;
      // the daily review reminder is native-only (scheduled via
      // services/localReminders.js using reminderHour/reminderMinute).
      // `promptedForOptIn` guarantees the contextual opt-in is offered once,
      // after a real session — never on a cold load.
      notifications: {
        enabled: false,
        dailyReminderEnabled: false,
        reminderHour: 19,
        reminderMinute: 0,
        promptedForOptIn: false,
      },
      // Transient (NOT persisted): set true by endSession() once per fresh load
      // so the contextual opt-in appears in-session, never on a cold start.
      optInEligible: false,
      setNotificationPrefs: (patch) => set((state) => ({ notifications: { ...state.notifications, ...patch } })),
      markOptInPrompted: () => set((state) => ({ notifications: { ...state.notifications, promptedForOptIn: OPT_IN_ROUND } })),
    }),
    {
      name: 'ree-tracker-secure-storage',
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({
        // Persisted so a flush after a restart can still prove who the queued
        // attempts belong to.
        ownerUid: state.ownerUid,
        // Persisted so a queue restored after a restart keeps the SAME session
        // id. It used to be transient, so every retry minted a fresh UUID —
        // which changed stableBatchKey and therefore the Idempotency-Key,
        // defeating exactly-once replay in precisely the crash-recovery case it
        // was built for, and creating a phantom ExamSession row per attempt.
        currentSessionId: state.currentSessionId,
        syncQueue: state.syncQueue,
        pendingWrites: state.pendingWrites,
        deadLetters: state.deadLetters,
        stats: state.stats,
        pomodoro: state.pomodoro,
        pomodoroWidget: state.pomodoroWidget,
        theme: state.theme,
        plainBackground: state.plainBackground,
        notifications: state.notifications,
        // isAdmin is deliberately NOT persisted. Rehydrating it meant anyone who
        // edited the IndexedDB record in DevTools got the full admin UI on the
        // next load. Server mutations still 403, so this was UI-only exposure —
        // but it advertised the admin surface, and it combined badly with the
        // admin-intent read endpoints that are only authenticated, not
        // authorized. AuthContext sets it from the server role on every boot.
        dynamicTOS: state.dynamicTOS, // 🚀 CRITICAL: Tells the store to remember your changes
        featureFlags: state.featureFlags // last-known flags survive offline restarts
      }),
      // Offline tab-close recovery: useSyncLifecycle mirrors the live syncQueue
      // to localStorage (a SYNC API) on pagehide, because the IDB persist above
      // is async and a fast close can drop the last attempt(s). This runs AFTER
      // IDB hydration completes, so merging is race-free; dedupe by id.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // The pre-paint script (index.html) reads the theme and the Plain
        // background from localStorage; the store restores them from
        // IndexedDB. Another tab can leave the two apart, and every load
        // then painted one look and switched to the other. Whatever was
        // restored is what the next load paints first.
        try {
          if (state.theme) localStorage.setItem('ree-theme', state.theme);
          localStorage.setItem('ree-texture', state.plainBackground ? 'off' : 'on');
        } catch { /* storage unavailable: the store still applies them */ }
        // Legacy pomodoro shape ({ timeLeft } counter, isWork) → the current
        // timer, and a block that expired while the app was closed moved on.
        const pomodoro = stampFocusLogs(state.pomodoro, migratePomodoro(state.pomodoro), auth.currentUser?.uid || state.ownerUid || null);
        const syncQueue = recoverMirror(state.syncQueue);
        // Published, not assigned onto `state`: the restored state has already
        // rendered, and an assignment reached no subscriber, so after an
        // upgrade the timer showed its old saved shape until the next change.
        useStore.setState({ pomodoro, syncQueue });
      }
    }
  )
);