// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

let mod;
const offer = (outcome = 'accepted') => Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
  prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome }),
});
beforeEach(async () => {
  localStorage.clear();
  vi.resetModules();
  mod = await import('./installPrompt');
});

describe('keeping the browser’s install offer for later', () => {
  it('holds it, tells the screen, and shows it once when asked', async () => {
    mod.startInstallWatch();
    expect(mod.installOffered()).toBe(false);
    const heard = vi.fn();
    mod.subscribeInstall(heard);
    const e = offer();
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true); // ours in place of the browser's bar
    expect(mod.installOffered()).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(await mod.install()).toBe(true);
    expect(e.prompt).toHaveBeenCalledTimes(1);
    expect(mod.installOffered()).toBe(false); // an offer works once
    expect(await mod.install()).toBe(false);
  });

  it('says no when the learner cancels, and forgets the offer once installed another way', async () => {
    mod.startInstallWatch();
    window.dispatchEvent(offer('dismissed'));
    expect(await mod.install()).toBe(false);
    window.dispatchEvent(offer());
    window.dispatchEvent(new Event('appinstalled'));
    expect(mod.installOffered()).toBe(false);
  });

  it('after "Not now", leaves the browser to offer it in its own way', () => {
    mod.startInstallWatch();
    mod.dismissInstall();
    expect(mod.installDismissed()).toBe(true);
    const e = offer();
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    expect(mod.installOffered()).toBe(false);
  });
});
