import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const push = { support: 'ready', on: false, enable: vi.fn() };
vi.mock('../../services/webPush', async (original) => ({
  ...(await original()),
  webPushSupport: () => push.support, webPushOn: () => push.on, enableWebPush: (...a) => push.enable(...a),
}));
const reportError = vi.fn();
vi.mock('../../services/appHealth', () => ({ reportError: (...a) => reportError(...a) }));
const downloadBlob = vi.fn();
vi.mock('../exam-export/deliver', () => ({ downloadBlob: (...a) => downloadBlob(...a) }));
const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const { default: NightReminder } = await import('./NightReminder');

const T = Date.parse('2026-12-27T21:00:00+08:00');
const MIN = 60_000;
const night = { id: 'NIGHT1', startsAt: new Date(T).toISOString(), weekly: true, timeLimitSecs: 1800, mine: true, config: { mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false } };
const show = (before = 3 * 24 * 60) => render(<NightReminder night={night} now={T - before * MIN} />);
const remindMe = () => screen.queryByRole('button', { name: 'Remind me' });

beforeEach(() => {
  Object.assign(push, { support: 'ready', on: false });
  [push.enable, reportError, downloadBlob, toast, toast.success, toast.error].forEach((f) => f.mockReset());
});
afterEach(() => vi.restoreAllMocks());

describe('not missing a battle night', () => {
  it('opens Google Calendar with the night filled in', () => {
    show();
    expect(screen.getByRole('link', { name: 'Add to calendar' }).href).toMatch(/^https:\/\/calendar\.google\.com\/.*20261227T130000Z/);
  });

  it('an iPhone gets a calendar file instead', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Add to calendar' }));
    expect(downloadBlob).toHaveBeenCalledWith(expect.objectContaining({ type: 'text/calendar' }), 'battle-night.ics');
  });

  it('Remind me signs this browser up, and then says so', async () => {
    push.enable.mockResolvedValue({ ok: true });
    show();
    fireEvent.click(remindMe());
    expect(await screen.findByText('This device will remind you about an hour before.')).toBeInTheDocument();
    expect(remindMe()).not.toBeInTheDocument();
    expect(toast.success).toHaveBeenCalled();
  });

  it('a phone that can’t reach the push service is sent to the calendar, and can try again', async () => {
    push.enable.mockRejectedValue(Object.assign(new Error('Web push browser'), { step: 'browser', cause: new Error('Registration failed - push service error') }));
    show();
    fireEvent.click(remindMe());
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/calendar instead/)));
    expect(reportError).toHaveBeenCalled();
    expect(remindMe()).toBeEnabled();
  });

  it('offers no push where there is none, or once it’s too late for one', () => {
    push.support = 'ios-home-screen';
    const a = show();
    expect(remindMe()).not.toBeInTheDocument();
    a.unmount();
    push.support = 'ready';
    const b = show(74);
    expect(remindMe()).not.toBeInTheDocument();
    b.unmount();
    push.on = true;
    show(74); // already on, but this one can't be promised
    expect(screen.queryByText(/will remind you/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add to calendar' })).toBeInTheDocument();
  });
});
