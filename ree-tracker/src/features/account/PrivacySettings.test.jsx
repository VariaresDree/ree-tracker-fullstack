// Account › Privacy: the "Show when I'm online" switch. It reads showPresence
// from the profile and saves it with PUT /api/user/settings; a failed save
// puts the switch back.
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
  apiRequest.mockImplementation(async (url, method) => (method === 'PUT' ? {} : { showPresence: true }));
});

describe('PrivacySettings', () => {
  it('reads the saved value and explains what it does', async () => {
    apiRequest.mockResolvedValue({ showPresence: false });
    render(<PrivacySettings />);
    expect(await sw()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/you still appear in rankings/)).toBeInTheDocument();
  });

  it('the privacy switch saves showPresence', async () => {
    render(<PrivacySettings />);
    const s = await sw();
    expect(s).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(s);
    expect(s).toHaveAttribute('aria-checked', 'false');
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/user/settings', 'PUT', { showPresence: false }));
    expect(s).toHaveAttribute('aria-checked', 'false');
  });

  it('a failed save reverts the switch', async () => {
    render(<PrivacySettings />);
    const s = await sw();
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    fireEvent.click(s);
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(s).toHaveAttribute('aria-checked', 'true');
  });
});
