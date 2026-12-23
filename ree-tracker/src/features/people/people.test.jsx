// Pictures and profile cards: what a learner picks, and what others open.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AVATAR_PICTURES, AVATAR_TINTS } from '@ree/shared/profile';

const auth = { currentUser: { uid: 'me', displayName: 'Rey' }, isAdmin: false, updateDisplayName: vi.fn(async () => {}) };
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
const apiRequest = vi.fn();
const updateUserProfile = vi.fn();
vi.mock('../../services/dbQueries', () => ({ apiRequest: (...a) => apiRequest(...a), updateUserProfile: (...a) => updateUserProfile(...a) }));
const toastFn = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toastFn }));
vi.mock('../../store/useStore', async () => {
  const { create } = await import('zustand');
  const store = create((set) => ({ stats: { avatar: null, examDate: '2027-04-18' }, setStats: (stats) => set({ stats }) }));
  return { useStore: store };
});

const noteOwnAvatar = vi.fn();
vi.mock('../../services/analyticsSync', () => ({ noteOwnAvatar: (...a) => noteOwnAvatar(...a) }));

const { useStore } = await import('../../store/useStore');
const { default: Avatar } = await import('../../components/Avatar');
const { TINTS } = await import('../../components/avatarTints');
const { default: ProfileCard } = await import('./ProfileCard');
const { default: ProfileForm } = await import('./ProfileForm');

const ANA = { uid: 'ana', displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examMonth: '2027-04', rank: 4 };
beforeEach(() => {
  apiRequest.mockReset();
  updateUserProfile.mockReset();
  toastFn.error.mockReset();
  auth.isAdmin = false;
  auth.currentUser = { uid: 'me', displayName: 'Rey' };
  useStore.setState({ stats: { avatar: null, examDate: '2027-04-18' } });
});
const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Avatar', () => {
  it('has a file for every picture offered, and a gradient for every colour', () => {
    for (const { id } of AVATAR_PICTURES) expect(existsSync(path.resolve(__dirname, `../../../public/avatars/${id}.svg`)), id).toBe(true);
    for (const t of AVATAR_TINTS) expect(TINTS[t], t).toHaveLength(2);
  });

  it('draws the picture, or the initial when there is none or its file is missing', () => {
    const { container, rerender } = render(<Avatar name="ana" avatar="pic:owl" />);
    expect(container.querySelector('img')).toHaveAttribute('src', '/avatars/owl.svg');
    fireEvent.error(container.querySelector('img'));
    expect(container).toHaveTextContent('A');
    // A new picture gets its own try.
    rerender(<Avatar name="ana" avatar="pic:cat" />);
    expect(container.querySelector('img')).toHaveAttribute('src', '/avatars/cat.svg');
    rerender(<Avatar name="ana" avatar="pic:../../x" />);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('ProfileCard', () => {
  it('shows the words, the exam month and the place, beside what the list knew', async () => {
    apiRequest.mockResolvedValue(ANA);
    wrap(<ProfileCard uid="ana" name="Ana" avatar="pic:owl" onClose={() => {}} />);
    const card = within(screen.getByRole('dialog', { name: 'Ana' }));
    expect(await card.findByText('EE from Cebu')).toBeInTheDocument();
    expect(card.getByText('USC')).toBeInTheDocument();
    expect(card.getByText('Board exam in April 2027')).toBeInTheDocument();
    expect(card.getByText('#4 overall')).toBeInTheDocument();
    expect(card.queryByRole('button', { name: /Clear/ })).toBeNull();
    expect(apiRequest).toHaveBeenCalledWith('/api/people/ana');
  });

  it('still opens when the rest can’t be loaded, and tries again', async () => {
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]')).mockResolvedValueOnce(ANA);
    wrap(<ProfileCard uid="ana" name="Ana" avatar={null} onClose={() => {}}><p>figures</p></ProfileCard>);
    expect(screen.getByText('figures')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('EE from Cebu')).toBeInTheDocument();
  });

  it('your own offers to edit it', async () => {
    apiRequest.mockResolvedValue({ ...ANA, uid: 'me', bio: null, school: null, examMonth: null });
    wrap(<ProfileCard uid="me" name="Rey" onClose={() => {}} />);
    expect(await screen.findByRole('link', { name: 'Edit your profile' })).toHaveAttribute('href', '/account#profile');
  });

  it('an admin can clear a bio, after a second press', async () => {
    auth.isAdmin = true;
    apiRequest.mockResolvedValue(ANA);
    wrap(<ProfileCard uid="ana" name="Ana" onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Clear bio and school' }));
    expect(apiRequest).not.toHaveBeenCalledWith('/api/people/ana/words', 'DELETE');
    fireEvent.click(screen.getByRole('button', { name: 'Yes, clear them' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/ana/words', 'DELETE'));
    await waitFor(() => expect(screen.queryByText('EE from Cebu')).toBeNull());
  });
});

describe('ProfileForm', () => {
  const saved = { success: true, user: { displayName: 'Rey', bio: 'Hello', school: null, showExam: false } };

  it('a picture saves as soon as it’s picked, here and in the sidebar', async () => {
    apiRequest.mockResolvedValue(saved);
    updateUserProfile.mockResolvedValue({});
    wrap(<ProfileForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Your picture' }));
    expect(sheet.getAllByRole('radio')).toHaveLength(24 + 8 + 1);
    fireEvent.click(sheet.getByRole('radio', { name: 'Owl' }));
    fireEvent.click(sheet.getByRole('button', { name: 'Use this picture' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ avatar: 'pic:owl' }));
    await waitFor(() => expect(useStore.getState().stats.avatar).toBe('pic:owl'));
    expect(useStore.getState().stats.examDate).toBe('2027-04-18');
    // Or Today would put the old one back from the copy it last fetched.
    expect(noteOwnAvatar).toHaveBeenCalledWith('pic:owl');
  });

  it('keeping the picture you have just closes the sheet', async () => {
    apiRequest.mockResolvedValue(saved);
    wrap(<ProfileForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Use this picture' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(updateUserProfile).not.toHaveBeenCalled();
  });

  it('saves what changed to the account first, then the name on this device', async () => {
    apiRequest.mockResolvedValue(saved);
    let finish;
    auth.updateDisplayName.mockImplementationOnce(async (n) => { auth.currentUser = { ...auth.currentUser, displayName: n }; });
    updateUserProfile.mockReturnValue(new Promise((r) => { finish = r; }));
    wrap(<ProfileForm />);
    const bio = await screen.findByLabelText('Bio');
    await waitFor(() => expect(bio).toHaveValue('Hello'));
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
    fireEvent.change(bio, { target: { value: 'EE reviewee' } });
    expect(screen.getByText('149 characters left')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Rey S.' } });
    fireEvent.click(screen.getByRole('switch', { name: /Show my exam month/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ displayName: 'Rey S.', bio: 'EE reviewee', showExam: true }));
    // Closed while it saves: words typed now would be lost when it lands.
    expect(bio).toBeDisabled();
    expect(auth.updateDisplayName).not.toHaveBeenCalled();
    finish({ user: { displayName: 'Rey S.', bio: 'EE reviewee', school: null, showExam: true } });
    await waitFor(() => expect(auth.updateDisplayName).toHaveBeenCalledWith('Rey S.'));
    await waitFor(() => expect(bio).toHaveValue('EE reviewee'));
    expect(screen.getByRole('button', { name: 'Save profile' })).toBeDisabled();
  });

  it('an account with no name can still save a bio', async () => {
    auth.currentUser = { uid: 'me', email: 'rey@example.com' };
    apiRequest.mockResolvedValue(saved);
    updateUserProfile.mockResolvedValue({ user: saved.user });
    wrap(<ProfileForm />);
    const bio = await screen.findByLabelText('Bio');
    await waitFor(() => expect(bio).toHaveValue('Hello'));
    fireEvent.change(bio, { target: { value: 'New' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ bio: 'New' }));
  });

  it('a server from before profiles leaves the words closed, so none are lost', async () => {
    apiRequest.mockResolvedValue({ success: true, user: { displayName: 'Rey' } });
    wrap(<ProfileForm />);
    expect(await screen.findByText(/Couldn’t load your bio and school/)).toBeInTheDocument();
    expect(screen.getByLabelText('Bio')).toBeDisabled();
  });

  it('when the profile can’t be read, says so and never saves blanks over it', async () => {
    apiRequest.mockRejectedValue(new Error('[OFFLINE]'));
    updateUserProfile.mockResolvedValue({});
    wrap(<ProfileForm />);
    expect(await screen.findByText(/Couldn’t load your bio and school/)).toBeInTheDocument();
    expect(screen.getByLabelText('Bio')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: 'Rey S.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ displayName: 'Rey S.' }));
  });
});
