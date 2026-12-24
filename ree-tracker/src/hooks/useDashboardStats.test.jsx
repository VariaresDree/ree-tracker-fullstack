// useDashboardStats: the reconciled stats Today and Progress share. Pins what
// moving the sync out of the old Dashboard must keep (one fetch per mount,
// answers merged on top) and what it adds (no skeleton when the payload is
// already here, no other account's numbers, refreshes from any caller).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { todayManila, dayBefore } from '@ree/shared';

const TODAY = todayManila();

let uid = 'u1';
// The Manila date the hook judges on; a test moves it to cross midnight.
let day = TODAY;
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: uid ? { uid } : null }) }));
vi.mock('./useManilaDay', () => ({ useManilaDay: () => day }));
vi.mock('../services/dbQueries', () => ({
  apiRequest: vi.fn(),
  fetchReadinessScore: vi.fn(),
}));
// The real store persists to IndexedDB; these tests need only its stats.
vi.mock('../store/useStore', async () => {
  const { create } = await import('zustand');
  const store = create((set) => ({
    stats: {}, dynamicTOS: {}, syncStatus: 'synced',
    setStats: (stats) => set({ stats }),
  }));
  return { useStore: store };
});

const { apiRequest, fetchReadinessScore } = await import('../services/dbQueries');
const { useStore } = await import('../store/useStore');
const { syncDashboardStats, __resetDashboardCache } = await import('../services/analyticsSync');
const { useDashboardStats, deriveKpi } = await import('./useDashboardStats');

const payload = (totalAnswered, theta = 0.4) => ({
  data: {
    profile: { totalAnswered, thetaRating: theta, globalStreak: 3 },
    microTopics: { Algebra: { subject: 'Mathematics', subtopic: 'Algebra', totalAttempts: 10, correctHits: 7, totalTimeSecs: 300 } },
    activityCalendar: { [TODAY]: totalAnswered },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  uid = 'u1';
  day = TODAY;
  __resetDashboardCache();
  useStore.setState({ stats: { dailyTarget: 50 }, dynamicTOS: {}, syncStatus: 'synced', ownerUid: null });
  apiRequest.mockResolvedValue(payload(10));
  fetchReadinessScore.mockResolvedValue({ score: 61 });
});

describe('useDashboardStats', () => {
  it('loads the server aggregate once, then reports reconciled stats and KPIs', async () => {
    const { result } = renderHook(() => useDashboardStats());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(apiRequest).toHaveBeenCalledTimes(1);
    expect(apiRequest).toHaveBeenCalledWith('/api/analytics/dashboard/u1');
    expect(result.current.activeStats.totalAnswered).toBe(10);
    expect(result.current.kpi).toMatchObject({ answered: 10, accuracy: 70, streak: 3 });
    expect(fetchReadinessScore).not.toHaveBeenCalled();
    expect(result.current.readiness).toBeNull();
  });

  it('a failed fetch on a device with no saved stats ends loading as unavailable, and retry fetches again', async () => {
    useStore.setState({ stats: null });
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    fetchReadinessScore.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useDashboardStats({ withReadiness: true }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.unavailable).toBe(true);
    expect(result.current.readinessSettled).toBe(true);
    expect(result.current.readiness).toBeNull();

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.unavailable).toBe(false));
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(result.current.activeStats.totalAnswered).toBe(10);
  });

  describe('numbers saved on this device', () => {
    const saved = (over) => useStore.setState({ stats: { uid: 'u1', totalAnswered: 8, activityCalendar: { [TODAY]: 8 }, ...over } });

    it('show at once, marked as not fresh until the server answers', async () => {
      saved();
      const { result } = renderHook(() => useDashboardStats());
      expect(result.current).toMatchObject({ loading: false, fresh: false });
      expect(result.current.kpi.answered).toBe(8);
      await waitFor(() => expect(result.current.fresh).toBe(true));
      expect(result.current.kpi.answered).toBe(10);
    });

    it('are the last word once the server can’t be reached', async () => {
      saved();
      apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
      const { result } = renderHook(() => useDashboardStats());
      await waitFor(() => expect(result.current.fresh).toBe(true));
      expect(result.current.kpi.answered).toBe(8);
    });

    it.each([
      ['another account’s', { uid: 'u2' }],
      ['of an unknown account', { uid: undefined }],
      ['from before the first answer', { totalAnswered: 0, activityCalendar: {} }],
    ])('%s never show early', async (_, over) => {
      saved(over);
      const { result } = renderHook(() => useDashboardStats());
      expect(result.current.loading).toBe(true);
      await waitFor(() => expect(result.current.loading).toBe(false));
    });

    it('with no name on them, belong to whoever this device’s answers do', async () => {
      saved({ uid: undefined, activityCalendar: { [TODAY]: 500 }, totalAnswered: 500 });
      useStore.setState({ ownerUid: 'u2' });
      const { result } = renderHook(() => useDashboardStats());
      await waitFor(() => expect(result.current.fresh).toBe(true));
      expect(result.current.activeStats.totalAnswered).toBe(10);
    });

    it('take the name of the account they came from, and leave another’s behind', async () => {
      saved({ uid: 'u2', examDate: '2027-04-26', activityCalendar: { [TODAY]: 500 }, totalAnswered: 500 });
      const { result } = renderHook(() => useDashboardStats());
      await waitFor(() => expect(result.current.fresh).toBe(true));
      expect(result.current.activeStats).toMatchObject({ uid: 'u1', totalAnswered: 10, examDate: null });
    });
  });

  it('with readiness, fetches the composite index too', async () => {
    const { result } = renderHook(() => useDashboardStats({ withReadiness: true }));
    await waitFor(() => expect(result.current.readiness).toEqual({ score: 61 }));
    expect(fetchReadinessScore).toHaveBeenCalledTimes(1);
  });

  it('a second page starts from the payload already fetched, with no skeleton', async () => {
    await syncDashboardStats('u1');
    const { result } = renderHook(() => useDashboardStats());
    expect(result.current.loading).toBe(false);
    expect(result.current.activeStats.totalAnswered).toBe(10);
  });

  it('never shows another account’s payload', async () => {
    await syncDashboardStats('u1');
    uid = 'u2';
    apiRequest.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useDashboardStats());
    expect(result.current.loading).toBe(true);
  });

  it('re-renders when anyone refreshes the aggregate, without fetching again itself', async () => {
    const { result } = renderHook(() => useDashboardStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    apiRequest.mockResolvedValue(payload(25, 0.9));
    // What the app-wide sync lifecycle does after an offline batch lands.
    await act(() => syncDashboardStats('u1'));
    expect(result.current.activeStats.totalAnswered).toBe(25);
    expect(result.current.activeStats.irt.theta).toBe(0.9);
    expect(apiRequest).toHaveBeenCalledTimes(2); // the mount and that refresh
  });

  it('offline, the fetch settles and the page shows this device’s stats', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    useStore.setState({ stats: { dailyTarget: 50, totalAnswered: 4, globalStreak: 1, lastActiveDate: TODAY, activityCalendar: { [TODAY]: 4 } } });
    const { result } = renderHook(() => useDashboardStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.kpi).toMatchObject({ answered: 4, streak: 1 });
  });

  // No fetch to correct it: the stats saved on this device still say 3 from the
  // last day anything was answered. The KPI judges it as of today.
  it('offline, a streak saved days ago reads 0 instead of the stored value', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    const lastDay = dayBefore(dayBefore(dayBefore(TODAY)));
    useStore.setState({ stats: { dailyTarget: 50, totalAnswered: 4, globalStreak: 3, lastActiveDate: lastDay, activityCalendar: { [lastDay]: 4 } } });
    const { result } = renderHook(() => useDashboardStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.kpi.streak).toBe(0);
  });

  // A screen left open overnight: nothing else re-renders it at midnight.
  it('at a new Manila day, re-judges the numbers and fetches the new day’s aggregate', async () => {
    const { result, rerender } = renderHook(() => useDashboardStats({ withReadiness: true }));
    await waitFor(() => expect(result.current.readiness).toEqual({ score: 61 }));
    expect(result.current.today).toBe(TODAY);
    expect(result.current.kpi.streak).toBe(3);
    expect(apiRequest).toHaveBeenCalledTimes(1);

    day = dayBefore('2099-01-03'); // days after TODAY's answers: the run is over
    apiRequest.mockReturnValue(new Promise(() => {})); // still on its way
    rerender();
    expect(result.current.today).toBe('2099-01-02');
    expect(result.current.kpi.streak).toBe(0);
    expect(apiRequest).toHaveBeenCalledTimes(2);
    expect(fetchReadinessScore).toHaveBeenCalledTimes(2);
  });
});

describe('deriveKpi', () => {
  it('accuracy and average time from the topic aggregate; zeros when empty', () => {
    expect(deriveKpi({ microTopics: { a: { attempts: 4, correct: 3, totalTime: 8000 } }, totalAnswered: 9, globalStreak: 2, activityCalendar: { [TODAY]: 9 } }))
      .toEqual({ answered: 9, accuracy: 75, avgSec: 2, streak: 2 });
    expect(deriveKpi(null)).toEqual({ answered: 0, accuracy: 0, avgSec: 0, streak: 0 });
  });

  it('streak: kept through yesterday, 0 once a whole day passes unanswered', () => {
    const yesterday = dayBefore(TODAY);
    expect(deriveKpi({ globalStreak: 5, activityCalendar: { [yesterday]: 3 } }).streak).toBe(5);
    expect(deriveKpi({ globalStreak: 5, activityCalendar: { [dayBefore(yesterday)]: 3 } }).streak).toBe(0);
  });

  it('streak: judged on the day it is given', () => {
    const stats = { globalStreak: 5, activityCalendar: { '2026-10-08': 3 } };
    expect(deriveKpi(stats, '2026-10-09').streak).toBe(5);
    expect(deriveKpi(stats, '2026-10-10').streak).toBe(0);
  });
});
