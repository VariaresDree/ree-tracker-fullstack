// Mock history comes from the server, headlines the PRC weighted average, and
// "removing" a sitting hides it — it never deletes the answers behind it.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Rows link to their review page, so the list renders inside a router.
const render = (ui) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

vi.mock('recharts', () => {
  const Stub = ({ children }) => <div>{children}</div>;
  return {
    ComposedChart: Stub, Line: ({ name }) => <i>line {name}</i>, Bar: ({ fill, children }) => <i data-testid="overall" data-fill={fill}>{children}</i>, XAxis: () => null, YAxis: () => null,
    CartesianGrid: () => null, Tooltip: () => null, Legend: () => null, ResponsiveContainer: Stub,
    ReferenceLine: () => null, Cell: () => null,
  };
});
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'user-hist' } }) }));

const fetchMockHistory = vi.fn();
const hideExamSession = vi.fn();
const unhideExamSession = vi.fn();
vi.mock('../services/dbQueries', () => ({
  fetchMockHistory: (...a) => fetchMockHistory(...a),
  hideExamSession: (...a) => hideExamSession(...a),
  unhideExamSession: (...a) => unhideExamSession(...a),
}));
const toast = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), dismiss: vi.fn() });
vi.mock('react-hot-toast', () => ({ default: toast }));
const forgetAssignedExams = vi.fn();
vi.mock('../features/assigned-exams/assignedExamsApi', () => ({ forgetAssignedExams: () => forgetAssignedExams() }));
const purgeSimulationLedger = vi.fn().mockResolvedValue();
vi.mock('../services/simulationLedger', () => ({
  purgeSimulationLedger: (...a) => purgeSimulationLedger(...a),
  dropLegacyLedger: vi.fn().mockResolvedValue(),
}));

const { default: MockBoardAnalytics } = await import('./MockBoardAnalytics');
const { forgetMockHistory } = await import('../services/mockHistoryCache');

const ROWS = [
  { id: 's1', date: '2026-10-01T03:00:00Z', mode: 'BOARD_SIM', kind: 'blended', score: 72, generalAverage: 69.3, verdict: 'FAILED', totalQuestions: 100, targetSubject: 'BLENDED', subjectScores: { Mathematics: 90, ESAS: 60, EE: 64 } },
  { id: 'b1', date: '2026-09-28T03:00:00Z', mode: 'BATTLE', kind: 'battle', score: 80, generalAverage: null, verdict: 'PASSED', totalQuestions: 10, targetSubject: 'EE', subjectScores: {} },
];

beforeEach(() => {
  forgetMockHistory();
  fetchMockHistory.mockReset();
  hideExamSession.mockReset();
  unhideExamSession.mockReset();
  forgetAssignedExams.mockReset();
  toast.mockClear();
  purgeSimulationLedger.mockClear();
});

describe('MockBoardAnalytics', () => {
  it('the trend’s key names only what is drawn, in a colour the theme has, and dates carry the full year', async () => {
    fetchMockHistory.mockResolvedValue([{ ...ROWS[0], subjectScores: { EE: 64, ESAS: 0 } }]);
    render(<MockBoardAnalytics />);
    expect(await screen.findByText('line EE')).toBeInTheDocument();
    expect(screen.queryByText('line Math')).not.toBeInTheDocument();
    expect(screen.getByText('line ESAS')).toBeInTheDocument(); // 0% is a score
    expect(screen.getByTestId('overall').dataset.fill).toMatch(/^var\(--/); // unset, the key's dot was black
    expect(screen.getAllByText('Oct 1, 2026')[0]).toBeInTheDocument(); // the row, as a table and as a phone card
  });

  it('lists server sittings, headlined by the weighted average, and retires the local ledger', async () => {
    fetchMockHistory.mockResolvedValue(ROWS);
    render(<MockBoardAnalytics />);
    // The format names the learner chose ("Mixed paper"), not "Full blended".
    expect((await screen.findAllByText('Mixed paper')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Battle').length).toBeGreaterThan(0);
    // GWA 69.3 to one decimal — rounded, it read "70%" beside Failed — never the raw 72.
    expect(screen.getAllByText('69.3%').length).toBeGreaterThan(0);
    expect(screen.queryByText('72%')).not.toBeInTheDocument();
    expect(screen.queryByText('70%')).not.toBeInTheDocument();
    await waitFor(() => expect(purgeSimulationLedger).toHaveBeenCalledWith('user-hist'));
  });

  it('"Remove" hides the sitting instead of deleting its answers', async () => {
    fetchMockHistory.mockResolvedValue(ROWS);
    hideExamSession.mockResolvedValue({ success: true });
    render(<MockBoardAnalytics />);
    const [firstRemove] = await screen.findAllByRole('button', { name: 'Remove from history' });
    fireEvent.click(firstRemove);
    expect(await screen.findByText(/still count toward your analytics/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(hideExamSession).toHaveBeenCalledTimes(1));
    expect(['s1', 'b1']).toContain(hideExamSession.mock.calls[0][0]);
  });

  it('names an assigned sitting by its set in Past sittings', async () => {
    fetchMockHistory.mockResolvedValue([{ ...ROWS[1], id: 'a2', kind: 'assigned', assignedExamId: 'x1', assignedExamTitle: 'Algebra - Test (MATH) CG2024A' }]);
    render(<MockBoardAnalytics />);
    expect((await screen.findAllByText('Assigned · Algebra · Test')).length).toBeGreaterThan(0);
  });

  // Owner's decision, 2026-11-26: a deleted try at an assigned exam is gone
  // from its tries and results too, and Undo brings it back.
  it('deleting a try at an assigned exam says so, refreshes the Assigned list, and Undo restores it', async () => {
    const assigned = { ...ROWS[1], id: 'a1', kind: 'assigned', assignedExamId: 'x1', assignedExamTitle: 'EE prelim' };
    fetchMockHistory.mockResolvedValue([assigned]);
    hideExamSession.mockResolvedValue({ success: true });
    unhideExamSession.mockResolvedValue({ success: true });
    render(<MockBoardAnalytics />);
    const [remove] = await screen.findAllByRole('button', { name: 'Remove from history' });
    fireEvent.click(remove);
    expect(await screen.findByText(/stops counting as a try at/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(hideExamSession).toHaveBeenCalledWith('a1'));
    expect(forgetAssignedExams).toHaveBeenCalledTimes(1);

    const content = toast.mock.calls.at(-1)[0]({ id: 't1' });
    const { getByRole, getByText } = rtlRender(content);
    expect(getByText(/Removed the .* try at EE prelim\./)).toBeInTheDocument();
    await act(async () => { fireEvent.click(getByRole('button', { name: 'Undo' })); });
    expect(toast.dismiss).toHaveBeenCalledWith('t1');
    await waitFor(() => expect(unhideExamSession).toHaveBeenCalledWith('a1'));
    await waitFor(() => expect(fetchMockHistory).toHaveBeenCalledTimes(2));
    expect(forgetAssignedExams).toHaveBeenCalledTimes(2);
  });

  it('links every sitting to its review', async () => {
    fetchMockHistory.mockResolvedValue(ROWS);
    render(<MockBoardAnalytics />);
    const links = await screen.findAllByRole('link', { name: /Review the/ });
    expect(links.map((a) => a.getAttribute('href'))).toEqual(expect.arrayContaining(['/exams/sittings/s1', '/exams/sittings/b1']));
  });

  it('offers to check a paper sheet: a scanned self-check lands in the outside scores', async () => {
    fetchMockHistory.mockResolvedValue(ROWS);
    render(<MockBoardAnalytics />);
    expect(await screen.findByRole('link', { name: 'Check a paper sheet' })).toHaveAttribute('href', '/scan?for=self');
  });

  it('asks the server again on every visit, so a sitting just finished is listed', async () => {
    fetchMockHistory.mockResolvedValueOnce(ROWS);
    const first = render(<MockBoardAnalytics />);
    await screen.findAllByText('Mixed paper');
    first.unmount();
    const fresh = { ...ROWS[0], id: 's9', kind: 'full-board', generalAverage: 74.2, verdict: 'PASSED' };
    fetchMockHistory.mockResolvedValueOnce([fresh, ...ROWS]);
    render(<MockBoardAnalytics />);
    expect((await screen.findAllByText('Full PRC board')).length).toBeGreaterThan(0);
    expect(fetchMockHistory).toHaveBeenCalledTimes(2);
  });

  it('says it couldn’t load, instead of "no mock boards yet"', async () => {
    fetchMockHistory.mockRejectedValue(new Error('[OFFLINE]'));
    render(<MockBoardAnalytics />);
    expect(await screen.findByText('Couldn’t load your mock history')).toBeInTheDocument();
    expect(screen.queryByText(/No mock boards yet/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
