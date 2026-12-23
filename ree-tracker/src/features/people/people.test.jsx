// Pictures and profile cards: what a learner picks, and what others open.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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

// The device's own picture handling: jsdom can't open or draw one.
const openPhoto = vi.fn();
const jpegOf = vi.fn(() => 'SlBFRw==');
vi.mock('./photoFile', () => ({ openPhoto: (...a) => openPhoto(...a), jpegOf: (...a) => jpegOf(...a) }));

const { useStore } = await import('../../store/useStore');
const { default: Avatar } = await import('../../components/Avatar');
const { TINTS } = await import('../../components/avatarTints');
const { default: ProfileCard } = await import('./ProfileCard');
const { default: ProfileForm } = await import('./ProfileForm');
const { requestRefetch } = await import('../../services/connection');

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

describe('a learner’s own photo', () => {
  it('shows from its own address', () => {
    const id = 'ab'.repeat(16);
    const { container } = render(<Avatar name="ana" avatar={`photo:${id}`} />);
    expect(container.querySelector('img')).toHaveAttribute('src', `/photos/${id}.jpg`);
  });

  it('after one was removed, keeping the initial still clears the notice', async () => {
    apiRequest.mockResolvedValue({ user: { bio: null, photoRemovedAt: '2026-12-23T02:00:00.000Z' } });
    updateUserProfile.mockResolvedValue({});
    wrap(<ProfileForm />);
    await screen.findByText(/Your reviewer removed your photo/);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Use this picture' }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledWith({ avatar: null }));
    await waitFor(() => expect(screen.queryByText(/Your reviewer removed your photo/)).toBeNull());
  });

  it('of two chosen in a hurry, the later one is placed and the other let go', async () => {
    apiRequest.mockResolvedValue({ user: { bio: null } });
    const slow = { src: 'blob:slow', w: 10, h: 10, img: {}, close: vi.fn() };
    let land;
    openPhoto.mockReturnValueOnce(new Promise((r) => { land = r; })).mockResolvedValueOnce({ src: 'blob:fast', w: 10, h: 10, img: {}, close: vi.fn() });
    wrap(<ProfileForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    const input = await screen.findByLabelText('Choose a photo');
    const picker = screen.getByRole('dialog', { name: 'Your picture' });
    fireEvent.change(input, { target: { files: [new File(['a'], 'a.jpg')] } });
    fireEvent.change(input, { target: { files: [new File(['b'], 'b.jpg')] } });
    const dialog = await screen.findByRole('dialog', { name: 'Place your photo' });
    land(slow);
    await waitFor(() => expect(slow.close).toHaveBeenCalled());
    expect(dialog.querySelector('img')).toHaveAttribute('src', 'blob:fast');
    // A new sheet, not the old one relabelled: opening one is what moves the
    // keyboard into it (jsdom can't see focus here, since it lays nothing out).
    expect(dialog).not.toBe(picker);
  });

  it('is chosen, placed and used, and shows at once', async () => {
    apiRequest.mockImplementation(async (url) => (url === '/api/people/me/photo' ? { avatar: 'photo:' + 'cd'.repeat(16) } : { success: true, user: { bio: null } }));
    openPhoto.mockResolvedValue({ src: 'blob:x', w: 1200, h: 800, img: {}, close: vi.fn() });
    wrap(<ProfileForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    const input = await screen.findByLabelText('Choose a photo');
    fireEvent.change(input, { target: { files: [new File(['x'], 'me.jpg', { type: 'image/jpeg' })] } });
    const spot = await screen.findByRole('group', { name: /Place your photo/ });
    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '2' } });
    fireEvent.keyDown(spot, { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: 'Use this photo' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/me/photo', 'POST', { data: 'SlBFRw==' }));
    expect(jpegOf.mock.calls[0][1]).toMatchObject({ zoom: 2, x: -10 });
    await waitFor(() => expect(useStore.getState().stats.avatar).toMatch(/^photo:/));
    expect(noteOwnAvatar).toHaveBeenLastCalledWith(expect.stringMatching(/^photo:/));
  });

  it('says so when the file can’t be opened', async () => {
    apiRequest.mockResolvedValue({ user: { bio: null } });
    openPhoto.mockRejectedValue(new Error('no'));
    wrap(<ProfileForm />);
    fireEvent.click(screen.getByRole('button', { name: 'Change picture' }));
    fireEvent.change(await screen.findByLabelText('Choose a photo'), { target: { files: [new File(['x'], 'notes.txt')] } });
    expect(await screen.findByText(/This device can’t open that file as a picture/)).toBeInTheDocument();
  });

  it('is told when the reviewer removed one', async () => {
    apiRequest.mockResolvedValue({ user: { bio: null, photoRemovedAt: '2026-12-23T02:00:00.000Z' } });
    wrap(<ProfileForm />);
    expect(await screen.findByText(/Your reviewer removed your photo/)).toBeInTheDocument();
  });
});

describe('ProfileCard', () => {
  it('reports another learner’s profile, saying what’s wrong', async () => {
    apiRequest.mockResolvedValue(ANA);
    wrap(<ProfileCard uid="ana" name="Ana" onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Report' }));
    fireEvent.click(screen.getByRole('button', { name: 'The picture' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/people/ana/report', 'POST', { about: 'picture' }));
    expect(await screen.findByText(/Your reviewer will look at it/)).toBeInTheDocument();
  });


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
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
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
    // Nothing to save yet, so nothing offering to.
    expect(screen.queryByRole('button', { name: 'Save profile' })).toBeNull();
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
    expect(screen.queryByRole('button', { name: 'Save profile' })).toBeNull();
  });

  it('asks for the profile again on reconnecting, and says so meanwhile', async () => {
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    wrap(<ProfileForm />);
    expect(await screen.findByText(/They’ll come once you’re connected/)).toBeInTheDocument();
    apiRequest.mockResolvedValue(saved);
    act(() => requestRefetch());
    await waitFor(() => expect(screen.getByLabelText('Bio')).toHaveValue('Hello'));
    expect(screen.queryByText(/They’ll come once/)).toBeNull();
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
