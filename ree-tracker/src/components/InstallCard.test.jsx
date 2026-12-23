import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

const state = { optInEligible: false, notifications: {} };
vi.mock('../store/slices', () => ({ useNotificationSlice: () => state }));
const push = { support: 'ready', on: false, standalone: false, ios: false };
vi.mock('../services/webPush', () => ({ webPushSupport: () => push.support, webPushOn: () => push.on, isStandalone: () => push.standalone, isIos: () => push.ios }));
const toast = Object.assign(vi.fn(), { success: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const { startInstallWatch } = await import('../services/installPrompt');
const { default: InstallCard } = await import('./InstallCard');
startInstallWatch();

const offer = (outcome = 'accepted') => {
  const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome }) });
  act(() => { window.dispatchEvent(e); });
  return e;
};
const card = () => screen.queryByRole('region', { name: 'Keep REE.ai one tap away' });

beforeEach(() => {
  localStorage.clear();
  Object.assign(state, { optInEligible: false, notifications: {} });
  Object.assign(push, { support: 'ready', on: false, standalone: false, ios: false });
  toast.success.mockReset();
});
afterEach(() => { act(() => { window.dispatchEvent(new Event('appinstalled')); }); });

describe('the install card', () => {
  it('waits for the browser’s offer, then installs from its button', async () => {
    render(<InstallCard />);
    expect(card()).not.toBeInTheDocument();
    const e = offer();
    expect(card()).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(e.prompt).toHaveBeenCalled();
    expect(card()).not.toBeInTheDocument();
  });

  it('"Not now" ends it on this device, and so does cancelling the browser’s question', async () => {
    const a = render(<InstallCard />);
    offer();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(card()).not.toBeInTheDocument();
    offer();
    expect(card()).not.toBeInTheDocument();
    a.unmount();

    localStorage.clear();
    render(<InstallCard />);
    offer('dismissed');
    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(localStorage.length).toBe(1));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('an iPhone tab gets the steps, since it has no offer to show', () => {
    push.ios = true;
    push.support = 'ios-home-screen';
    render(<InstallCard />);
    expect(card()).toHaveTextContent('Add to Home Screen');
    expect(screen.queryByRole('button', { name: 'Install' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(card()).not.toBeInTheDocument();
  });

  it('never beside the reminder offer, and never in the installed app', () => {
    state.optInEligible = true;
    const a = render(<InstallCard />);
    offer();
    expect(card()).not.toBeInTheDocument();
    a.unmount();
    // Where that offer shows nothing (no push in this browser), this one may.
    push.support = 'unsupported';
    const b = render(<InstallCard />);
    expect(card()).toBeInTheDocument();
    b.unmount();
    push.standalone = true;
    push.ios = true;
    render(<InstallCard />);
    expect(card()).not.toBeInTheDocument();
  });
});
