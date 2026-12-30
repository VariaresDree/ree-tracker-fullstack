// The one-time reminder offer after a first session. It floated over the
// bottom of the screen everywhere, which on a phone covered the new practice
// summary's next steps; on Practice it now lives inside the summary.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('../services/localReminders', () => ({ scheduleDailyReminder: vi.fn() }));
vi.mock('../services/reminderPrefs', () => ({ applyDailyReminder: vi.fn(async () => ({ ok: true, from: 'device' })) }));
let support = 'ready';
let registered = false;
vi.mock('../services/webPush', () => ({ webPushSupport: () => support, webPushOn: () => registered }));
const turnOnWebReminder = vi.fn();
vi.mock('../services/webReminder', () => ({ formatHour: (h) => `${h - 12}:00 PM`, turnOnWebReminder: (...a) => turnOnWebReminder(...a) }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
let slice;
vi.mock('../store/slices', () => ({ useNotificationSlice: () => slice }));

const { default: NotificationOptIn } = await import('./NotificationOptIn');
const { OPT_IN_ROUND, owesOptIn } = await import('../services/optInRound');

const renderAt = (path, props) => render(
  <MemoryRouter initialEntries={[path]}><NotificationOptIn {...props} /></MemoryRouter>,
);

beforeEach(() => {
  support = 'ready';
  registered = false;
  vi.clearAllMocks();
  slice = {
    notifications: { promptedForOptIn: false, reminderHour: 19, reminderMinute: 0 },
    optInEligible: true,
    setNotificationPrefs: vi.fn(),
    markOptInPrompted: vi.fn(),
  };
});

describe('NotificationOptIn', () => {
  it('floats over other pages after a session', () => {
    const { container } = renderAt('/');
    expect(screen.getByText('Keep your streak alive?')).toBeInTheDocument();
    expect(container.firstChild.className).toMatch(/\bfixed\b/);
  });

  it('while a results screen hosts it inline, the floating copy hides; it returns after', () => {
    const results = renderAt('/practice', { inline: true });
    const floating = renderAt('/progress');
    expect(screen.getAllByText('Keep your streak alive?')).toHaveLength(1);
    expect(results.container.firstChild.className).not.toMatch(/\bfixed\b/);
    expect(floating.container).toBeEmptyDOMElement();

    results.unmount();
    expect(screen.getAllByText('Keep your streak alive?')).toHaveLength(1);
    expect(floating.container.firstChild.className).toMatch(/\bfixed\b/);
  });

  it('shows only once, and "Not now" records that', () => {
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(slice.markOptInPrompted).toHaveBeenCalled();

    slice = { ...slice, notifications: { ...slice.notifications, promptedForOptIn: OPT_IN_ROUND } };
    const { container } = renderAt('/', { inline: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('signs this browser up for the reminder, and says what it is for', async () => {
    turnOnWebReminder.mockResolvedValue({ ok: true, hour: 19, message: 'Daily reminder set for 7:00 PM.' });
    renderAt('/');
    expect(screen.getByText(/A daily nudge at 7:00 PM with what’s due, and a note when your reviewer posts an exam/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on reminders' }));
    await vi.waitFor(() => expect(slice.markOptInPrompted).toHaveBeenCalled());
    expect(turnOnWebReminder).toHaveBeenCalledWith(19);
    expect(slice.setNotificationPrefs).toHaveBeenCalledWith({ enabled: true, dailyReminderEnabled: true, reminderHour: 19 });
  });

  it('a server that didn’t answer keeps the offer; a refusal ends it', async () => {
    turnOnWebReminder.mockResolvedValueOnce({ ok: false, message: 'The server didn’t answer.' });
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Turn on reminders' }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('The server didn’t answer.'));
    expect(slice.markOptInPrompted).not.toHaveBeenCalled();
    turnOnWebReminder.mockResolvedValueOnce({ ok: false, refused: true, message: 'Blocked.' });
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on reminders' }));
    await vi.waitFor(() => expect(slice.markOptInPrompted).toHaveBeenCalled());
  });

  it('a phone that can’t reach the push service is offered its own calendar instead', async () => {
    turnOnWebReminder.mockResolvedValueOnce({ ok: false, pushHelp: true, message: 'x' });
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Turn on reminders' }));
    const link = await screen.findByRole('link', { name: 'Add to calendar' });
    expect(new URL(link.href).searchParams.get('recur')).toMatch(/^RRULE:FREQ=DAILY/);
    expect(screen.queryByRole('button', { name: 'Turn on reminders' })).toBeNull();
    expect(slice.markOptInPrompted).not.toHaveBeenCalled();
    link.addEventListener('click', (e) => e.preventDefault());
    fireEvent.click(link);
    await vi.waitFor(() => expect(slice.markOptInPrompted).toHaveBeenCalled());
  });

  it('shows only where there is something to turn on', () => {
    for (const s of ['unsupported', 'unconfigured', 'blocked']) {
      support = s;
      const { container, unmount } = renderAt('/');
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
    support = 'ios-home-screen';
    const ios = renderAt('/');
    expect(screen.getByText(/add REE.ai to your Home Screen first/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn on reminders' })).toBeNull();
    ios.unmount();
    support = 'ready';
    registered = true;
    expect(renderAt('/').container).toBeEmptyDOMElement();
  });

  it('is owed once more to anyone asked before it could sign a browser up', () => {
    expect(owesOptIn({ promptedForOptIn: true })).toBe(true);
    expect(owesOptIn({ promptedForOptIn: false })).toBe(true);
    expect(owesOptIn({ promptedForOptIn: OPT_IN_ROUND })).toBe(false);
    expect(owesOptIn({ promptedForOptIn: true, dailyReminderEnabled: true })).toBe(false);
  });
});
