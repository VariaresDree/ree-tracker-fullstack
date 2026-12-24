// @vitest-environment jsdom
// Appearance settings are device preferences: the background and card style
// reach the page at once, are remembered for the pre-paint script, and
// survives a sign-out like the theme does.
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../config/firebaseDb', () => ({ auth: { currentUser: null } }));
vi.mock('../services/dbQueries', () => ({ apiRequest: vi.fn(), updateCommandParameters: vi.fn() }));
const idbMem = new Map();
vi.mock('idb-keyval', () => ({
  get: async (k) => idbMem.get(k),
  set: async (k, v) => { idbMem.set(k, v); },
  del: async (k) => { idbMem.delete(k); },
}));

const { useStore } = await import('./useStore');

const { DEFAULT_LOOK } = await import('../theme/applyAppearance');

afterEach(() => {
  useStore.getState().setLook(DEFAULT_LOOK);
  localStorage.removeItem('ree-look');
});

describe('the look', () => {
  it('reaches the page at once, is remembered, and one change keeps the others', () => {
    useStore.getState().setLook({ strength: 'off' });
    useStore.getState().setLook({ card: 'outlined' });
    expect(useStore.getState().look).toEqual({ ...DEFAULT_LOOK, strength: 'off', card: 'outlined' });
    expect(document.documentElement.getAttribute('data-texture')).toBe('off');
    expect(document.documentElement.getAttribute('data-card')).toBe('outlined');
    expect(JSON.parse(localStorage.getItem('ree-look'))).toMatchObject({ strength: 'off', card: 'outlined' });
    useStore.getState().setLook({ strength: 'clear' });
    expect(document.documentElement.hasAttribute('data-texture')).toBe(false);
  });

  it('is persisted with the theme and kept through a sign-out', async () => {
    useStore.getState().setLook({ strength: 'soft' });
    expect(useStore.persist.getOptions().partialize(useStore.getState())).toMatchObject({ look: { strength: 'soft' } });
    await useStore.getState().resetStore();
    expect(useStore.getState().look.strength).toBe('soft');
  });
});

describe('the pre-paint copy follows the restored store', () => {
  it('after restoring from IndexedDB, localStorage holds what was restored', async () => {
    localStorage.setItem('ree-look', JSON.stringify({ ...DEFAULT_LOOK, strength: 'off' }));
    localStorage.setItem('ree-theme', 'paper');
    idbMem.set('ree-tracker-secure-storage', JSON.stringify({ state: { look: { ...DEFAULT_LOOK, card: 'flat' }, theme: 'ocean' }, version: 0 }));
    await useStore.persist.rehydrate();
    expect(useStore.getState().look).toMatchObject({ strength: 'clear', card: 'flat' });
    expect(JSON.parse(localStorage.getItem('ree-look')).card).toBe('flat');
    expect(localStorage.getItem('ree-theme')).toBe('ocean');
    idbMem.clear();
  });

  it('a store saved before there was a look keeps what this device has', async () => {
    useStore.getState().setLook({ strength: 'off' });
    idbMem.set('ree-tracker-secure-storage', JSON.stringify({ state: { plainBackground: true, theme: 'dark' }, version: 0 }));
    await useStore.persist.rehydrate();
    expect(useStore.getState().look.strength).toBe('off');
    idbMem.clear();
  });
});
