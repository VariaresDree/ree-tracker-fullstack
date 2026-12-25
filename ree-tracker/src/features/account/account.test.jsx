// Account (2026-10 reorganization). One place for the exam date and daily
// target — they had three editors (Profile, the Daily targets "Config" and the
// planner) — plus the data actions that used to hide inside Daily targets, and
// password reset / change, which the app never had.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const state = {
    stats: { examDate: '2026-11-20', dailyTarget: 50 },
    saveExamConfig: vi.fn(() => Promise.resolve()),
    purgeAnalytics: vi.fn(() => Promise.resolve()),
    syncQueue: [],
    pendingWrites: [],
    resetStore: vi.fn(),
};
vi.mock('../../store/useStore', () => ({ useStore: (sel) => sel(state) }));
const auth = {
    currentUser: { uid: 'u1', email: 'rey@example.com' },
    resetPassword: vi.fn(() => Promise.resolve()),
    changePassword: vi.fn(() => Promise.resolve()),
    reauthenticate: vi.fn(() => Promise.resolve({})),
    logout: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
};
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../../hooks/useNetworkStatus', () => ({ useNetworkStatus: () => true }));
const toast = Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const forgetDashboardStats = vi.fn();
vi.mock('../../services/analyticsSync', () => ({ forgetDashboardStats: () => forgetDashboardStats() }));
const purgeApiCache = vi.fn(() => Promise.resolve(true));
vi.mock('../../services/apiCache', () => ({ purgeApiCache: () => purgeApiCache() }));
const deleteUserCache = vi.fn(() => Promise.resolve());
vi.mock('../../services/userCache', async (original) => ({ ...(await original()), deleteUserCache: (name) => deleteUserCache(name) }));
const deleteAccount = vi.fn(() => Promise.resolve());
const generateStudyPlan = vi.fn(() => Promise.resolve({ tasksCreated: 42 }));
vi.mock('../../services/dbQueries', () => ({ deleteAccount: () => deleteAccount(), generateStudyPlan: (...a) => generateStudyPlan(...a) }));
vi.mock('../../services/simulationLedger', () => ({ purgeSimulationLedger: vi.fn(() => Promise.resolve()) }));
const deleteUser = vi.fn(() => Promise.resolve());
vi.mock('firebase/auth', () => ({ deleteUser: (u) => deleteUser(u) }));

const { default: ExamPlanForm } = await import('./ExamPlanForm');
const { default: DataSettings } = await import('./DataSettings');
const { default: SecuritySettings } = await import('./SecuritySettings');
const { default: Login } = await import('../../pages/Login');

beforeEach(() => { vi.clearAllMocks(); });

describe('ExamPlanForm — the one editor for the exam date and daily target', () => {
    it('saves both fields', async () => {
        render(<ExamPlanForm />);
        fireEvent.change(screen.getByLabelText('Exam date'), { target: { value: '2027-04-10' } });
        fireEvent.change(screen.getByLabelText('Daily target'), { target: { value: '80' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(state.saveExamConfig).toHaveBeenCalledWith({ examDate: '2027-04-10', dailyTarget: 80 }));
        expect(toast.success).toHaveBeenCalled();
    });

    it('a published board date is one tap, and says when to apply', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
        render(<ExamPlanForm />);
        fireEvent.click(screen.getByRole('button', { name: 'Apr 26–27, 2027' }));
        expect(screen.getByLabelText('Exam date')).toHaveValue('2027-04-26');
        expect(screen.getByRole('button', { name: 'Apr 26–27, 2027' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('PRC takes applications Jan 26 to Mar 29.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(state.saveExamConfig).toHaveBeenCalledWith({ examDate: '2027-04-26', dailyTarget: 50 }));
        vi.useRealTimers();
    });

    it('reports when it has unsaved edits, and when they are saved', async () => {
        const onDirtyChange = vi.fn();
        render(<ExamPlanForm onDirtyChange={onDirtyChange} />);
        fireEvent.change(screen.getByLabelText('Daily target'), { target: { value: '70' } });
        expect(onDirtyChange).toHaveBeenLastCalledWith(true);
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
    });

    it('in Settings, offers to save only once there is something to', async () => {
        render(<ExamPlanForm offerPlan saveWhenChanged />);
        expect(screen.queryByRole('button', { name: 'Save exam plan' })).toBeNull();
        fireEvent.change(screen.getByLabelText('Daily target'), { target: { value: '80' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Save exam plan' })).toBeNull());
        // Asking for a plan with nothing else changed is something to save, too.
        fireEvent.click(screen.getByRole('checkbox', { name: /Plan my weeks/ }));
        expect(screen.getByRole('button', { name: 'Save exam plan' })).toBeInTheDocument();
    });

    it('a study plan that couldn’t be made can be tried again, and one made isn’t made twice', async () => {
        const { stats } = state;
        state.stats = { examDate: '2099-04-01', dailyTarget: 50 };
        render(<ExamPlanForm offerPlan saveWhenChanged />);
        const box = screen.getByRole('checkbox', { name: /Plan my weeks/ });
        fireEvent.click(box);
        generateStudyPlan.mockRejectedValueOnce(new Error('asleep'));
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(generateStudyPlan).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Save exam plan' })).toBeEnabled());
        expect(box).toBeChecked();
        generateStudyPlan.mockResolvedValueOnce({ tasksCreated: 12 });
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Save exam plan' })).toBeNull());
        expect(box).not.toBeChecked();
        state.stats = stats;
    });

    it('an edit undone is no edit: a value saved elsewhere can come in again', () => {
        const dirty = vi.fn();
        render(<ExamPlanForm onDirtyChange={dirty} />);
        const target = screen.getByLabelText('Daily target');
        const was = target.value;
        fireEvent.change(target, { target: { value: '60' } });
        expect(dirty).toHaveBeenLastCalledWith(true);
        fireEvent.change(target, { target: { value: was } });
        expect(dirty).toHaveBeenLastCalledWith(false);
    });

    it('shows the per-subject split of the target', () => {
        render(<ExamPlanForm />);
        expect(screen.getByText(/Mathematics 12 · ESAS 15 · EE 23/)).toBeInTheDocument();
    });

    it('rejects a target outside 10–500 without saving', () => {
        render(<ExamPlanForm />);
        fireEvent.change(screen.getByLabelText('Daily target'), { target: { value: '5' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        expect(screen.getByText(/between 10 and 500/)).toBeInTheDocument();
        expect(state.saveExamConfig).not.toHaveBeenCalled();
    });

    it('offline, keeps the plan on the device and says it syncs later', async () => {
        state.saveExamConfig.mockResolvedValueOnce({ queued: true });
        render(<ExamPlanForm />);
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved on this device. It syncs when you reconnect.'));
    });

    it('as a first-run step, can also make the study plan, and reports back', async () => {
        const future = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
        state.stats = { examDate: null, dailyTarget: 50 };
        state.dynamicTOS = { EE: ['Machines'], Mathematics: ['Algebra'] };
        state.saveExamConfig.mockResolvedValueOnce({ queued: false });
        const onSaved = vi.fn();
        render(<ExamPlanForm offerPlan submitLabel="Save and continue" onSaved={onSaved} />);
        expect(screen.getByRole('checkbox', { name: /Plan my weeks to the exam/ })).toBeChecked();
        fireEvent.change(screen.getByLabelText('Exam date'), { target: { value: future } });
        fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ examDate: future, dailyTarget: 50, planned: true }));
        // heaviest subject first
        expect(generateStudyPlan).toHaveBeenCalledWith(future, [
            { subject: 'EE', subtopic: 'Machines', weight: expect.any(Number) },
            { subject: 'Mathematics', subtopic: 'Algebra', weight: expect.any(Number) },
        ]);
        expect(toast.success).toHaveBeenCalledWith('Exam plan saved, and 42 study tasks added to Progress › Study plan.');
        state.stats = { examDate: '2026-11-20', dailyTarget: 50 };
        delete state.dynamicTOS;
    });

    it('with an exam date already set, leaves the plan box unticked so a working plan isn\u2019t replaced unasked', async () => {
        const future = new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
        state.stats = { examDate: future, dailyTarget: 50 };
        state.saveExamConfig.mockResolvedValueOnce({ queued: false });
        generateStudyPlan.mockClear();
        render(<ExamPlanForm offerPlan submitLabel="Save and continue" />);
        expect(screen.getByRole('checkbox', { name: /Plan my weeks to the exam/ })).not.toBeChecked();
        fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }));
        await waitFor(() => expect(state.saveExamConfig).toHaveBeenCalled());
        expect(generateStudyPlan).not.toHaveBeenCalled();
        state.stats = { examDate: '2026-11-20', dailyTarget: 50 };
    });
});

describe('DataSettings — nothing destructive without a confirm', () => {
    it('offers no "Reset today" (today’s counts come from recorded answers)', () => {
        render(<DataSettings />);
        expect(screen.queryByRole('button', { name: /reset today/i })).not.toBeInTheDocument();
    });

    it('deleting all analytics asks first, then forgets the cached numbers', async () => {
        render(<DataSettings />);
        fireEvent.click(screen.getByRole('button', { name: /delete all analytics/i }));
        expect(state.purgeAnalytics).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Delete analytics' }));
        await waitFor(() => expect(state.purgeAnalytics).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(forgetDashboardStats).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(deleteUserCache).toHaveBeenCalledWith('badges'));
        expect(purgeApiCache).toHaveBeenCalledTimes(1);
    });

    it('says plainly what goes and what stays, before and in the confirm', () => {
        render(<DataSettings />);
        const goes = /due reviews and mistake tags/;
        const stays = /notes, bookmarks and formula card ratings/;
        expect(screen.getByText(goes)).toHaveTextContent(stays);
        fireEvent.click(screen.getByRole('button', { name: /delete all analytics/i }));
        const confirm = screen.getByRole('dialog', { name: 'Delete all analytics?' });
        expect(confirm).toHaveTextContent(goes);
        expect(confirm).toHaveTextContent(stays);
    });

    it('says how many unsynced changes it discards', () => {
        state.syncQueue = [{}, {}];
        state.pendingWrites = [{}];
        render(<DataSettings />);
        fireEvent.click(screen.getByRole('button', { name: /delete all analytics/i }));
        expect(screen.getByText(/3 changes on this device haven’t synced yet/)).toBeInTheDocument();
        state.syncQueue = [];
        state.pendingWrites = [];
    });
});

describe('ExamPlanForm — clearing the date', () => {
    it('sends null so the date is removed', async () => {
        render(<ExamPlanForm />);
        fireEvent.change(screen.getByLabelText('Exam date'), { target: { value: '' } });
        fireEvent.click(screen.getByRole('button', { name: 'Save exam plan' }));
        await waitFor(() => expect(state.saveExamConfig).toHaveBeenCalledWith({ examDate: null, dailyTarget: 50 }));
    });
});

describe('SecuritySettings — delete account', () => {
    const openDelete = () => {
        render(<SecuritySettings />);
        fireEvent.click(screen.getByRole('button', { name: /delete account/i }));
        fireEvent.change(screen.getByLabelText('Type "DELETE" to confirm'), { target: { value: 'DELETE' } });
    };

    it('a wrong password stops before anything is deleted', async () => {
        auth.reauthenticate.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }));
        openDelete();
        fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'nope' } });
        fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
        expect(await screen.findByText('That current password isn’t right.')).toBeInTheDocument();
        expect(deleteAccount).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('confirms the password, then deletes the data, then the sign-in', async () => {
        const order = [];
        auth.reauthenticate.mockImplementationOnce(async () => { order.push('reauth'); });
        deleteAccount.mockImplementationOnce(async () => { order.push('server'); });
        deleteUser.mockImplementationOnce(async () => { order.push('firebase'); });
        openDelete();
        fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'right-pass' } });
        fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));
        await waitFor(() => expect(state.resetStore).toHaveBeenCalled());
        expect(auth.reauthenticate).toHaveBeenCalledWith('right-pass');
        expect(order).toEqual(['reauth', 'server', 'firebase']);
    });

    it('needs the password before it can be pressed', () => {
        openDelete();
        expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeDisabled();
    });
});

describe('SecuritySettings — password', () => {
    it('emails a reset link to the signed-in address', async () => {
        render(<SecuritySettings />);
        fireEvent.click(screen.getByRole('button', { name: /send a reset email/i }));
        await waitFor(() => expect(auth.resetPassword).toHaveBeenCalledWith('rey@example.com'));
    });

    it('changes the password after checking the new one twice', async () => {
        render(<SecuritySettings />);
        fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'old-pass' } });
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-pass-1' } });
        fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-pass-2' } });
        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        expect(screen.getByText(/don’t match/)).toBeInTheDocument();
        expect(auth.changePassword).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-pass-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        await waitFor(() => expect(auth.changePassword).toHaveBeenCalledWith('old-pass', 'new-pass-1'));
    });

    it('a wrong current password gets a plain message', async () => {
        auth.changePassword.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'auth/invalid-credential' }));
        render(<SecuritySettings />);
        fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'bad' } });
        fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'new-pass-1' } });
        fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'new-pass-1' } });
        fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
        expect(await screen.findByText(/current password isn’t right/)).toBeInTheDocument();
    });
});

describe('Login — forgot password', () => {
    it('asks for the email first, then sends the reset link', async () => {
        render(<Login />);
        fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
        expect(screen.getByText(/enter your email/i)).toBeInTheDocument();
        expect(auth.resetPassword).not.toHaveBeenCalled();

        fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'rey@example.com' } });
        fireEvent.click(screen.getByRole('button', { name: /forgot password/i }));
        await waitFor(() => expect(auth.resetPassword).toHaveBeenCalledWith('rey@example.com'));
    });
});

describe('Login — someone sent a link', () => {
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('says what the link opens, and that signing in or up goes to it', () => {
        window.history.replaceState(null, '', '/battle-night/SUNDAY');
        render(<Login />);
        expect(screen.getByText('This link opens a battle night. Sign in and you’ll go straight to it.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Create an account' }));
        expect(screen.getByText('This link opens a battle night. Create an account and you’ll go straight to it.')).toBeInTheDocument();
        expect(screen.getByLabelText('Display name')).toBeInTheDocument();
    });

    it('says nothing extra at the front door', () => {
        render(<Login />);
        expect(screen.queryByText(/This link opens/)).not.toBeInTheDocument();
    });
});

describe('Login — error messages', () => {
    it('shows a plain message, not the raw Firebase error', async () => {
        auth.login.mockRejectedValueOnce(Object.assign(new Error('Firebase: Error (auth/invalid-credential).'), { code: 'auth/invalid-credential' }));
        render(<Login />);
        fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'rey@example.com' } });
        fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: 'wrong-pass' } });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('That email and password don’t match an account.');
        expect(screen.queryByText(/auth\/invalid-credential/)).not.toBeInTheDocument();
    });
});
