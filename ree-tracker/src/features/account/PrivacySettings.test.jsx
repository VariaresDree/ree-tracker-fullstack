// Account › Privacy: the "Show when I'm online" switch. It reads showPresence
// from the profile ({ success, user: { showPresence } }, as GET
// /api/user/profile replies) and saves it with PUT /api/user/settings; a
// failed save puts the switch back.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
const apiRequest = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a) }));

const { default: toast } = await import('react-hot-toast');
const { default: PrivacySettings } = await import('./PrivacySettings');

const sw = () => screen.findByRole('switch', { name: 'Show when I’m online' });

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockImplementation(async (url, method) => (method === 'PUT' ? {} : { success: true, user: { showPresence: true } }));
});

describe('PrivacySettings', () => {
  it('server says false: the switch reads off, and the hint describes it', async () => {
    apiRequest.mockResolvedValue({ success: true, user: { showPresence: false } });
    render(<PrivacySettings />);
    const s = await sw();
    await waitFor(() => expect(s).toHaveAttribute('aria-checked', 'false'));
    expect(s).toBeEnabled();
    expect(s).toHaveAccessibleDescription(/you still appear in This week and Overall/);
  });

  it('a profile without the field reads on', async () => {
    apiRequest.mockResolvedValue({ success: true, user: {} });
    render(<PrivacySettings />);
    const s = await sw();
    await waitFor(() => expect(s).toBeEnabled());
    expect(s).toHaveAttribute('aria-checked', 'true');
  });

  it('a failed profile load says so instead of a silently disabled switch', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    render(<PrivacySettings />);
    expect(await screen.findByText('Couldn’t load this setting. Try again later.')).toBeInTheDocument();
    expect(await sw()).toBeDisabled();
  });

  it('the privacy switch saves showPresence', async () => {
    render(<PrivacySettings />);
    const s = await sw();
    await waitFor(() => expect(s).toBeEnabled());
    expect(s).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(s);
    expect(s).toHaveAttribute('aria-checked', 'false');
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/user/settings', 'PUT', { showPresence: false }));
    expect(s).toHaveAttribute('aria-checked', 'false');
  });

  it('a failed save reverts the switch', async () => {
    render(<PrivacySettings />);
    const s = await sw();
    await waitFor(() => expect(s).toBeEnabled());
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    fireEvent.click(s);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(s).toHaveAttribute('aria-checked', 'true');
  });
});
