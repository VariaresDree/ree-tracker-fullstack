// src/features/assigned-exams/AssignedExamsTab.test.jsx
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest';
import { act, cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { apiRequest, createMultiplayerBattle } from '../../services/dbQueries';
import AssignedExamsTab from './AssignedExamsTab';
import { __resetAssignedExamList } from './assignedExamsApi';
import { retakeConfig } from '../exams/review/retake';
import { useStore } from '../../store/useStore';
import { pickSubject } from '../../utils/subjectBalance';

vi.mock('../../services/dbQueries', () => ({ apiRequest: vi.fn(), createMultiplayerBattle: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
// The store keeps itself in IndexedDB, which jsdom hasn't got.
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {}, createStore: () => undefined }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));
const printed = vi.hoisted(() => ({ createPrintedSetFromConfig: vi.fn() }));
vi.mock('../paper-sets/printedSetsApi', () => printed);

const exam = (over = {}) => ({
  id: 'x1', title: 'EE prelim, week 3', description: 'Circuits 1 and Machinery 1.', subject: 'EE', itemCount: 40,
  timeLimitSecs: 8640, publishedAt: '2026-11-20T03:00:00Z', mine: null, class: null,
  sectionId: 'test-or-evaluation', topicId: null, sortOrder: 0, ...over,
});
// The sections in the reviewer's order, and the syllabus (backend listForLearner).
const SECTIONS = [
  { id: 'preboard', name: 'Preboard', mode: 'timed' },
  { id: 'test-or-evaluation', name: 'Test or Evaluation', mode: 'timed' },
  { id: 'practice-problems', name: 'Practice Problems', mode: 'practice' },
  { id: 'topic-check', name: 'Topic Check', mode: 'timed' },
];
const MODS = ['Electric Circuits 1', 'Electric Circuits 2', 'Electrical Machinery 1', 'Electrical Machinery 2', 'Electrical Apparatus & Devices'];
const SYLLABUS = [
  { id: 'alg', subject: 'Mathematics', name: 'Algebra', sortOrder: 1 },
  { id: 'trig', subject: 'Mathematics', name: 'Trigonometry', sortOrder: 2 },
  ...MODS.map((name, i) => ({ id: `ee${i}`, subject: 'EE', name, sortOrder: i + 1 })),
  { id: 'psa', subject: 'EE', name: 'Power System Analysis', sortOrder: 16 },
];
const run = { id: 'x1', title: 'EE prelim, week 3', timeLimitSecs: 8640, questions: [{ id: 'q1', subject: 'EE', subtopic: null, text: 'Find P', options: ['1', '2'], answer: '2', fixedExplanation: 'P = VI' }] };

// The simulator stub shows the router state it was opened with.
function Simulator() {
  return <pre data-testid="simulator-state">{JSON.stringify(useLocation().state)}</pre>;
}
const simulatorState = () => JSON.parse(screen.getByTestId('simulator-state').textContent);
const renderTab = (at = '/exams?tab=assigned') => render(
  <MemoryRouter initialEntries={[at]}>
    <Routes>
      <Route path="/exams" element={<AssignedExamsTab />} />
      <Route path="/simulator" element={<Simulator />} />
      <Route path="/practice" element={<Simulator />} />
      <Route path="/battle/:id" element={<p>battle lobby</p>} />
      <Route path="/print/:id" element={<p>print preview</p>} />
      <Route path="/exams/sittings/:id" element={<p>review page</p>} />
    </Routes>
  </MemoryRouter>,
);

let items;
beforeEach(() => {
  pickSubject(null);
  useStore.setState({ stats: null });
  __resetAssignedExamList();
  vi.clearAllMocks();
  localStorage.clear();
  items = [exam(), exam({ id: 'x2', title: 'ESAS mock', subject: 'ESAS', mine: { attempts: 2, best: 78, first: 64 }, class: { average: 66, takers: 5, rank: 2 } })];
  apiRequest.mockImplementation(async (url) => (url.endsWith('/questions') ? run : { items, sections: SECTIONS, syllabus: SYLLABUS }));
});

const headings = (level) => screen.getAllByRole('heading', { level }).map((h) => h.textContent);
// A card's groups (sections in a topic, topics in a section): lists named by their label.
const groups = (scope = document.body) => within(scope).getAllByRole('list').filter((l) => l.hasAttribute('aria-labelledby'))
  .map((l) => document.getElementById(l.getAttribute('aria-labelledby')).textContent);

describe('Exams › Assigned', () => {
  it('shows each posted set in its card: size, time, and whether this learner has sat it', async () => {
    renderTab();
    const fresh = await screen.findByRole('article', { name: 'EE prelim, week 3' });
    expect(within(fresh).getByText('Up next')).toBeInTheDocument();
    expect(fresh).toHaveTextContent('40 items');
    expect(fresh).toHaveTextContent('2 h 24 min timed');
    // Not in a syllabus topic: the whole subject's card, under its section.
    expect(screen.getByRole('progressbar', { name: 'Whole subject: 0 of 1 sets done' })).toBeInTheDocument();
    expect(groups()).toEqual(['Test or Evaluation · 1']);
    expect(within(fresh).getByText('Circuits 1 and Machinery 1.')).toBeInTheDocument();
    expect(within(fresh).getByRole('button', { name: 'Start: EE prelim, week 3' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /ESAS/ }));
    const sat = screen.getByRole('article', { name: 'ESAS mock' });
    expect(within(sat).getByText('Best 78% · 2 tries')).toBeInTheDocument();
    expect(within(sat).getByText('Your place: #2 of 5 · Class average 66%')).toBeInTheDocument();
    expect(within(sat).getByRole('button', { name: 'Take again: ESAS mock' })).toBeInTheDocument();
  });

  it('a set published after the last visit shows New', async () => {
    items = [exam({ id: 'a', title: 'First', publishedAt: '2026-12-01T00:00:00Z' }), exam({ id: 'b', title: 'Second', publishedAt: '2026-12-12T00:00:00Z' })];
    apiRequest.mockImplementation(async () => ({ items, sections: SECTIONS, syllabus: SYLLABUS, seenAt: '2026-12-10T00:00:00Z' }));
    renderTab();
    const second = await screen.findByRole('article', { name: 'Second' });
    expect(within(second).getByText('New')).toBeInTheDocument();
  });

  it('a set published before it shows no New pill', async () => {
    items = [exam({ id: 'a', title: 'First', publishedAt: '2026-12-01T00:00:00Z' }), exam({ id: 'b', title: 'Second', publishedAt: '2026-12-12T00:00:00Z' })];
    apiRequest.mockImplementation(async () => ({ items, sections: SECTIONS, syllabus: SYLLABUS, seenAt: '2026-12-10T00:00:00Z' }));
    renderTab();
    const first = await screen.findByRole('article', { name: 'First' });
    expect(within(first).getByText('Up next')).toBeInTheDocument();
    expect(within(first).queryByText('New')).not.toBeInTheDocument();
  });

  it('lays a subject out by the syllabus: the whole subject first, then each topic in order, its sets under their sections', async () => {
    items = [
      exam({ id: 'p1', title: 'Trigonometry - Practice Problems', kind: 'practice-set', subject: 'Mathematics', sectionId: 'practice-problems', topicId: 'trig' }),
      exam({ id: 't1', title: 'Trigonometry - Test', subject: 'Mathematics', topicId: 'trig' }),
      exam({ id: 'a1', title: 'Algebra - Test 1', subject: 'Mathematics', topicId: 'alg', sortOrder: 1 }),
      exam({ id: 'a2', title: 'Algebra - Evaluation', subject: 'Mathematics', topicId: 'alg', sortOrder: 0 }),
      exam({ id: 'pb', title: 'Math Preboard 1 (MATH) CG2024A', subject: 'Mathematics', sectionId: 'preboard' }),
      exam({ id: 'e1', title: 'Fault Analysis - Test (EE) CG2024A', subject: 'EE', topicId: 'psa' }),
    ];
    renderTab();
    await screen.findByRole('heading', { level: 3, name: 'Algebra' });
    expect(within(screen.getByRole('radiogroup', { name: 'Subject' })).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Math · 5', 'EE · 1']);
    expect(screen.getByRole('radio', { name: 'By topic' })).toBeChecked();
    expect(headings(3)).toEqual(['Whole subject', 'Algebra', 'Trigonometry']);
    expect(screen.queryByText(/Fault Analysis/)).toBeNull();
    // Inside a card, the reviewer's order; a set leads with its topic and part.
    const algebra = screen.getByRole('heading', { level: 3, name: 'Algebra' }).closest('section');
    expect(within(algebra).getAllByRole('article').map((a) => a.querySelector('p.font-semibold').textContent)).toEqual(['Algebra · Evaluation', 'Algebra · Test 1']);
    const trig = screen.getByRole('heading', { level: 3, name: 'Trigonometry' }).closest('section');
    expect(groups(trig)).toEqual(['Test or Evaluation · 1', 'Practice Problems · 1']);
    expect(within(trig).getByRole('article', { name: 'Trigonometry · Practice Problems' })).toHaveTextContent('40 items');
    expect(within(trig).getByRole('article', { name: 'Trigonometry · Practice Problems' })).toHaveTextContent('untimed');
    // A set in a practice section opens on untimed practice, and says where it sits.
    fireEvent.click(within(trig).getByRole('button', { name: 'Start: Trigonometry - Practice Problems' }));
    const sheet = screen.getByRole('dialog', { name: 'Trigonometry · Practice Problems' });
    expect(within(sheet).getByRole('radio', { name: 'Practice' })).toBeChecked();
    expect(sheet).toHaveTextContent('Practice Problems · Trigonometry');
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    // Fault Analysis sits under Power System Analysis, its syllabus topic.
    fireEvent.click(screen.getByRole('radio', { name: 'EE · 1' }));
    expect(headings(3)).toEqual(['Power System Analysis']);
    expect(screen.getByRole('article', { name: 'Fault Analysis · Test' })).toBeInTheDocument();
  });

  it('arranges by section on request: each section in the reviewer’s order, its sets under their topics', async () => {
    items = [
      exam({ id: 'p1', title: 'Trigonometry - Practice Problems', subject: 'Mathematics', sectionId: 'practice-problems', topicId: 'trig' }),
      exam({ id: 't1', title: 'Trigonometry - Test', subject: 'Mathematics', topicId: 'trig' }),
      exam({ id: 'a1', title: 'Algebra - Test', subject: 'Mathematics', topicId: 'alg' }),
      exam({ id: 'pb', title: 'Math Preboard 1 (MATH) CG2024A', subject: 'Mathematics', sectionId: 'preboard' }),
    ];
    renderTab();
    await screen.findByRole('heading', { level: 3, name: 'Algebra' });
    fireEvent.click(screen.getByRole('radio', { name: 'By section' }));
    expect(headings(3)).toEqual(['Preboard', 'Test or Evaluation', 'Practice Problems']);
    const tests = screen.getByRole('heading', { level: 3, name: 'Test or Evaluation' }).closest('section');
    expect(groups(tests)).toEqual(['Algebra · 1', 'Trigonometry · 1']);
    // Each row keeps its topic: "Algebra · Test".
    expect(within(tests).getAllByRole('article').map((a) => a.querySelector('p.font-semibold').textContent)).toEqual(['Algebra · Test', 'Trigonometry · Test']);
    const preboard = screen.getByRole('heading', { level: 3, name: 'Preboard' }).closest('section');
    expect(groups(preboard)).toEqual(['Whole subject · 1']);
    // The section, not the old set type, says how a set starts.
    fireEvent.click(screen.getByRole('button', { name: 'Start: Trigonometry - Practice Problems' }));
    expect(within(screen.getByRole('dialog', { name: 'Trigonometry · Practice Problems' })).getByRole('radio', { name: 'Practice' })).toBeChecked();
  });

  it('shows what is left to take, or what is taken', async () => {
    items = [exam({ id: 't', title: 'Taken one', mine: { attempts: 1, best: 80, first: 80 } }), exam({ id: 'n', title: 'New one' })];
    renderTab();
    await screen.findByText('New one');
    fireEvent.click(screen.getByRole('radio', { name: 'To take · 1' }));
    expect(screen.queryByText('Taken one')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Taken · 1' }));
    expect(screen.queryByText('New one')).toBeNull();
    expect(screen.getByText('Taken one')).toBeInTheDocument();
  });

  it('shows how much of a set the learner has practised, and counts a set practised in full as done', async () => {
    items = [
      exam({ id: 'p1', title: 'Algebra - Practice Problems', itemCount: 4, practised: { answered: 4, right: 3 }, subject: 'Mathematics', sectionId: 'practice-problems', topicId: 'alg' }),
      exam({ id: 'p2', title: 'Algebra - Test', itemCount: 50, practised: { answered: 20, right: 15 }, subject: 'Mathematics', topicId: 'alg' }),
    ];
    renderTab();
    expect(await screen.findByRole('article', { name: 'Algebra · Practice Problems' })).toHaveTextContent('Practised 4 of 4 · 75% right');
    expect(screen.getByRole('progressbar', { name: 'Algebra: 1 of 2 sets done' })).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Algebra · Test' })).getByText('Up next')).toBeInTheDocument();
  });

  it('Review last try still opens the review', async () => {
    items = [exam({ mine: { attempts: 2, best: 80, first: 60, lastSessionId: 's9', lastAt: '2026-11-30T00:00:00Z' } })];
    renderTab();
    fireEvent.click(await screen.findByRole('link', { name: 'Review last try: EE prelim, week 3' }));
    expect(await screen.findByText('review page')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('resumes an unfinished timed sitting of the set from its card', async () => {
    localStorage.setItem('ree_sim_cache', JSON.stringify({
      config: { retake: { kind: 'assigned', assignedExamId: 'x1' } }, questions: [{ id: 'q1' }, { id: 'q2' }], answers: { q1: 'A' }, endTime: Date.now() + 30 * 60 * 1000,
    }));
    renderTab();
    const card = (await screen.findByText('EE prelim, week 3')).closest('article');
    expect(card).toHaveTextContent(/Unfinished: 1 of 2 answered · (30m 00s|29m \d\ds) left/);
    fireEvent.click(within(card).getByRole('button', { name: 'Resume: EE prelim, week 3' }));
    expect(simulatorState()).toEqual({ resumeDraft: true });
  });

  it('asks before a timed start replaces another unfinished exam', async () => {
    localStorage.setItem('ree_sim_cache', JSON.stringify({ config: {}, questions: [{ id: 'q1' }], answers: {}, endTime: Date.now() + 60 * 60 * 1000 }));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('alert')).toHaveTextContent('You have an unfinished exam on this device');
    expect(within(sheet).getByRole('button', { name: 'Start anyway' })).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Resume that one' }));
    expect(simulatorState()).toEqual({ resumeDraft: true });
  });

  it('the start sheet says the first timed try counts in the ranking', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    expect(screen.getByRole('dialog', { name: 'EE prelim, week 3' })).toHaveTextContent('Your first timed try sets your place in this set and counts for your reviewer, so take it when you’re ready. Only your reviewer sees everyone’s places.');
  });

  it('a long paper can be taken a part at a time, which is no try at the exam', async () => {
    items[0] = { ...items[0], itemCount: 100, timeLimitSecs: 21600 };
    const base = apiRequest.getMockImplementation();
    const questions = Array.from({ length: 100 }, (_, i) => ({ id: `q${i + 1}`, text: `Q${i + 1}`, subject: 'EE', subtopic: 'Circuits' }));
    apiRequest.mockImplementation(async (url, ...rest) => (url.includes('/questions?') ? { id: 'x1', title: 'EE prelim, week 3', timeLimitSecs: 21600, questions } : base(url, ...rest)));
    renderTab('/exams?tab=assigned&start=x1');
    const sheet = await screen.findByRole('dialog');
    const pick = within(sheet).getByLabelText('How much of it?');
    expect(within(pick).getAllByRole('option').map((o) => o.textContent)).toEqual(['All 100 items · 6 h', 'Items 1–50 · 3 h', 'Items 51–100 · 3 h']);
    fireEvent.change(pick, { target: { value: '1' } });
    expect(sheet).toHaveTextContent('3 h on the clock for these 50 items. A part is for practice');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start timed' }));
    await screen.findByTestId('simulator-state');
    const { retake } = simulatorState();
    expect(retake).toMatchObject({ kind: 'part', assigned: { title: 'EE prelim, week 3 · items 51–100', timeLimitSecs: 10800 } });
    expect(retake.questions.map((q) => q.id)).toEqual(questions.slice(50).map((q) => q.id));
    // Only that part is asked for.
    expect(apiRequest.mock.calls.at(-1)[0]).toBe('/api/assigned-exams/x1/questions?from=51&to=100');
  });

  it('a problem set half done continues with the items not answered yet', async () => {
    const questions = Array.from({ length: 5 }, (_, i) => ({ id: `q${i + 1}`, text: `Q${i + 1}`, subject: 'EE', subtopic: 'Circuits' }));
    items = [exam({ id: 'p1', title: 'Fault Analysis - Practice Problems', itemCount: 5, sectionId: 'practice-problems', topicId: 'psa', practised: { answered: 2, right: 1 } })];
    apiRequest.mockImplementation(async (url) => (url.includes('/questions?left=100') ? { id: 'p1', title: 'Fault Analysis', timeLimitSecs: 600, questions, answeredIds: ['q1', 'q3'] } : { items, sections: SECTIONS, syllabus: SYLLABUS }));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue: Fault Analysis - Practice Problems' }));
    const sheet = screen.getByRole('dialog');
    const pick = within(sheet).getByLabelText('How much of it?');
    expect(pick).toHaveDisplayValue('What’s left · 3 items');
    // Timed is on the whole set: there's nothing to pick.
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Timed' }));
    expect(within(sheet).queryByLabelText('How much of it?')).toBeNull();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Practice' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start practice' }));
    await screen.findByTestId('simulator-state');
    expect(simulatorState().preset).toMatchObject({ keepOrder: true, count: 3 });
    expect(simulatorState().preset.items.map((q) => q.id)).toEqual(['q2', 'q4', 'q5']);
  });

  it('?start=<id> (Today’s link) opens that set’s Start sheet; closing it leaves the list', async () => {
    renderTab('/exams?tab=assigned&start=x1');
    const sheet = await screen.findByRole('dialog', { name: 'EE prelim, week 3' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start: EE prelim, week 3' })).toBeInTheDocument();
  });

  it('runs it timed in the simulator with its own time', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    const sheet = screen.getByRole('dialog', { name: 'EE prelim, week 3' });
    expect(sheet).toHaveTextContent('40 items, numbered as your reviewer set them. Pass mark 70%');
    expect(sheet).toHaveTextContent('Your first timed try sets your place in this set');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start timed' }));
    expect(await screen.findByTestId('simulator-state')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/api/assigned-exams/x1/questions', 'GET', null, expect.anything());
    expect(simulatorState().retake).toMatchObject({
      ownerUid: 'u1', kind: 'assigned', assigned: { id: 'x1', title: 'EE prelim, week 3', timeLimitSecs: 8640, section: 'Test or Evaluation' },
    });
    expect(simulatorState().retake.questions[0]).toMatchObject({ id: 'q1', question: 'Find P', explanation: 'P = VI', subtopic: 'General' });
  });

  it('practises it untimed, in order, outside the reviewer’s results', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    const sheet = screen.getByRole('dialog', { name: 'EE prelim, week 3' });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Practice' }));
    expect(sheet).toHaveTextContent('No time limit');
    expect(sheet).toHaveTextContent('not your reviewer’s results');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start practice' }));
    await screen.findByTestId('simulator-state');
    expect(simulatorState().preset).toMatchObject({ source: 'items', keepOrder: true, count: 1, items: [expect.objectContaining({ id: 'q1' })] });
  });

  it('keeps the sheet open with the reason when the exam can’t be opened', async () => {
    apiRequest.mockImplementation(async (url) => {
      if (url.endsWith('/questions')) throw Object.assign(new Error('You’re in a battle with some of these questions. Finish it first.'), { status: 409 });
      return { items, sections: SECTIONS, syllabus: SYLLABUS };
    });
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start timed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Finish it first');
    expect(screen.queryByTestId('simulator-state')).toBeNull();
  });

  it('hosts a battle on the exam and opens its lobby', async () => {
    createMultiplayerBattle.mockResolvedValue('ABC123');
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Battle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Host battle' }));
    expect(await screen.findByText('battle lobby')).toBeInTheDocument();
    expect(createMultiplayerBattle).toHaveBeenCalledWith({ mode: 'assigned', assignedExamId: 'x1' }, 8640);
  });

  it('prints the exam: a set of it, opened in the print preview', async () => {
    printed.createPrintedSetFromConfig.mockResolvedValue({ set: { id: 'K7P29QXAM3TD' }, status: 'sent' });
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Print' }));
    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveTextContent('scan your answer sheet to score it');
    expect((await axe(sheet)).violations).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Print this exam' }));
    expect(await screen.findByText('print preview')).toBeInTheDocument();
    expect(printed.createPrintedSetFromConfig).toHaveBeenCalledWith({ mode: 'assigned', assignedExamId: 'x1', subject: 'EE', timeLimitMins: 144 });
  });

  it('an exam past one set’s 150 questions prints a part at a time; other ways keep the whole of it', async () => {
    items = [exam({ itemCount: 200, timeLimitSecs: 200 * 180 })];
    printed.createPrintedSetFromConfig.mockRejectedValue(Object.assign(new Error('This paper is too large to save. Choose fewer questions.'), { name: 'ExportError' }));
    renderTab('/exams?tab=assigned&start=x1&how=print');
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('radio', { name: 'Print' })).toBeChecked();
    const much = within(sheet).getByLabelText('How much of it?');
    expect([...much.options].map((o) => o.textContent)[0]).toMatch(/^Items 1–50/);
    expect(sheet).toHaveTextContent('holds up to 150 questions');
    fireEvent.change(much, { target: { value: '1' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Print this exam' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('too large');
    expect(printed.createPrintedSetFromConfig).toHaveBeenCalledWith({ mode: 'assigned', assignedExamId: 'x1', subject: 'EE', timeLimitMins: 150, from: 51, to: 100 });
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Timed' }));
    expect([...within(sheet).getByLabelText('How much of it?').options][0].textContent).toMatch(/^All 200 items/);
  });

  it('says why a battle couldn’t be hosted', async () => {
    createMultiplayerBattle.mockRejectedValue(new Error('Question pool unavailable for that configuration.'));
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Battle' }));
    fireEvent.click(screen.getByRole('button', { name: 'Host battle' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Question pool unavailable');
    expect(screen.getByRole('button', { name: 'Host battle' })).toBeEnabled();
  });

  it('shows sets it can’t start yet, or any more, without a way in', async () => {
    items = [
      exam({ id: 'c', title: 'Closed one', availability: 'closed', closesAt: '2026-11-20T09:00:00Z', mine: { attempts: 1, best: 55, first: 55 } }),
      exam({ id: 'l', title: 'Locked one', availability: 'locked' }),
      exam({ id: 'u', title: 'Upcoming one', availability: 'upcoming', opensAt: '2026-11-28T00:00:00Z' }),
      exam({ id: 'o', title: 'Open one', availability: 'open', closesAt: '2026-11-30T09:00:00Z' }),
    ];
    renderTab();
    await screen.findByText('Open one');
    const card = (title) => screen.getByText(title).closest('article');
    expect(card('Open one')).toHaveTextContent(/Closes /);
    expect(within(card('Upcoming one')).getByText('Not open yet')).toBeInTheDocument();
    expect(card('Upcoming one')).toHaveTextContent(/Opens /);
    expect(within(card('Locked one')).getByText('Your reviewer has locked it for now.')).toBeInTheDocument();
    expect(within(card('Closed one')).getByText('Best 55% · 1 try')).toBeInTheDocument();
    for (const t of ['Upcoming one', 'Locked one', 'Closed one']) expect(within(card(t)).queryByRole('button')).toBeNull();
    expect(within(card('Open one')).getByRole('button', { name: 'Start: Open one' })).toBeInTheDocument();
  });

  it('offers no subject tabs when there is one subject', async () => {
    items = [exam()];
    renderTab();
    await screen.findByText('EE prelim, week 3');
    expect(screen.queryByRole('radiogroup', { name: 'Subject' })).toBeNull();
  });

  it('says so when nothing is posted yet', async () => {
    items = [];
    renderTab();
    expect(await screen.findByText('No assigned exams yet')).toBeInTheDocument();
  });

  it('offers another try when the list won’t load', async () => {
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    renderTab();
    expect(await screen.findByText(/You’re offline/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('EE prelim, week 3')).toBeInTheDocument();
  });
});

describe('Exams › Assigned, a long list', () => {
  // EE: five syllabus topics of two sets each; Math: one.
  const big = () => [
    ...MODS.flatMap((m, i) => [
      exam({ id: `t${i}`, title: `${m} - Test (EE) CG2024A`, topicId: `ee${i}` }),
      exam({ id: `p${i}`, title: `${m} - Practice Problems (EE) CG2024A`, sectionId: 'practice-problems', topicId: `ee${i}` }),
    ]),
    // Taken, so the list opens on EE, the first subject with something to take.
    exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg', mine: { attempts: 1, best: 90, first: 90 } }),
  ];
  function Where() {
    return <p data-testid="where">{useLocation().search}</p>;
  }
  const renderAt = (url = '/exams?tab=assigned') => render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/exams" element={<><AssignedExamsTab /><Where /></>} />
        <Route path="/simulator" element={<Simulator />} />
      </Routes>
    </MemoryRouter>,
  );

  describe('the subject it opens on', () => {
    // Something to take in both subjects, for a learner who only answers Math.
    const mathOnly = { microTopics: { Algebra: { subject: 'Mathematics', attempts: 200 } } };
    const both = () => [...big(), exam({ id: 'a2', title: 'Algebra - Topic Check (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg' })];
    const chosen = () => screen.getByRole('radio', { checked: true, name: /^(Math|ESAS|EE) ·/ }).textContent;

    it('is the one furthest behind its share of the board, and says why', async () => {
      items = both();
      useStore.setState({ stats: mathOnly });
      renderAt();
      expect(await screen.findByText('EE is 45% of the board but under 1% of your answers.')).toBeInTheDocument();
      expect(chosen()).toMatch(/^EE/);
      // Picking Math holds for the next visit, and the line goes.
      fireEvent.click(screen.getByRole('radio', { name: /^Math ·/ }));
      expect(screen.queryByText(/of your answers/)).toBeNull();
    });

    it('is the first with something to take when no subject is behind, and an address wins', async () => {
      items = both();
      renderAt();
      await waitFor(() => expect(chosen()).toMatch(/^Math/));
      cleanup();
      useStore.setState({ stats: mathOnly });
      renderAt('/exams?tab=assigned&subject=Mathematics');
      await waitFor(() => expect(chosen()).toMatch(/^Math/));
      expect(screen.queryByText(/of your answers/)).toBeNull();
    });

    it('is the subject last picked, on this list or on Topics', async () => {
      items = both();
      useStore.setState({ stats: mathOnly });
      pickSubject('Mathematics');
      renderAt();
      await waitFor(() => expect(chosen()).toMatch(/^Math/));
      expect(screen.queryByText(/of your answers/)).toBeNull();
    });
  });

  it('folds each topic to one line: how far along, and the next set with its Start', async () => {
    items = big();
    items[0] = { ...items[0], mine: { attempts: 1, best: 80, first: 80 } };
    renderAt();
    const circuits = (await screen.findByRole('button', { name: 'Electric Circuits 1' })).closest('section');
    expect(screen.getByRole('button', { name: 'Electric Circuits 1' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(circuits).queryByRole('article')).toBeNull();
    expect(circuits).toHaveTextContent('1 of 2 sets done');
    expect(circuits).toHaveTextContent('Up next: Electric Circuits 1 · Practice Problems');
    fireEvent.click(within(circuits).getByRole('button', { name: 'Start: Electric Circuits 1 - Practice Problems (EE) CG2024A' }));
    expect(screen.getByRole('dialog', { name: 'Electric Circuits 1 · Practice Problems' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    // Opening a card shows its sets; Open all opens every one.
    fireEvent.click(screen.getByRole('button', { name: 'Electric Circuits 1' }));
    expect(within(circuits).getAllByRole('article')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }));
    expect(screen.getAllByRole('article')).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Fold all' }));
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  // One a card was fifteen down the page, and none of them stood out.
  it('one filled button: the first card with something to take, folded or open', async () => {
    items = big();
    const filled = () => screen.getAllByRole('button').filter((b) => /--btn-ink/.test(b.className)).map((b) => b.getAttribute('aria-label'));
    renderAt();
    await screen.findByRole('button', { name: 'Electric Circuits 1' });
    expect(filled()).toHaveLength(1);
    expect(filled()[0]).toMatch(/^Start: Electric Circuits 1/);
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }));
    expect(filled()).toHaveLength(1);
    expect(filled()[0]).toMatch(/^Start: Electric Circuits 1/);
  });

  it('Up next names the set in full', async () => {
    items = big();
    items[0] = { ...items[0], mine: { attempts: 1, best: 80, first: 80 } };
    renderAt();
    const circuits = (await screen.findByRole('button', { name: 'Electric Circuits 1' })).closest('section');
    expect(circuits).toHaveTextContent('Up next: Electric Circuits 1 · Practice Problems');
  });

  it('shows one topic from the picker, and keeps the subject and topic in the address', async () => {
    items = big();
    renderAt();
    const picker = await screen.findByRole('combobox', { name: 'Topic' });
    expect([...picker.options].map((o) => o.textContent)).toEqual([
      'All topics · 5', ...MODS.map((m) => `${m} · 0 of 2 done`),
    ]);
    fireEvent.change(picker, { target: { value: 'ee3' } });
    expect(headings(3)).toEqual(['Electrical Machinery 2']);
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByTestId('where').textContent).toContain('topic=ee3');
    // Another subject starts on All topics.
    fireEvent.click(screen.getByRole('radio', { name: 'Math · 1' }));
    expect(screen.getByTestId('where').textContent).toContain('subject=Mathematics');
    expect(screen.getByTestId('where').textContent).not.toContain('topic=');
  });

  it('picks a section the same way, By section', async () => {
    items = big();
    renderAt();
    fireEvent.click(await screen.findByRole('radio', { name: 'By section' }));
    const picker = screen.getByRole('combobox', { name: 'Section' });
    expect([...picker.options].map((o) => o.textContent)).toEqual(['All sections · 2', 'Test or Evaluation · 0 of 5 done', 'Practice Problems · 0 of 5 done']);
    fireEvent.change(picker, { target: { value: 'practice-problems' } });
    expect(headings(3)).toEqual(['Practice Problems']);
    expect(groups()).toEqual(MODS.map((m) => `${m} · 1`));
    expect(screen.getByTestId('where').textContent).toContain('view=section&section=practice-problems');
  });

  it('opens on the subject and topic in the address', async () => {
    items = big();
    renderAt('/exams?tab=assigned&subject=EE&topic=ee4');
    expect(await screen.findByRole('heading', { level: 3, name: 'Electrical Apparatus & Devices' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('searches every subject by title, topic or section, naming each card’s subject', async () => {
    items = [...big(), exam({ id: 'fa', title: 'Fault Analysis - Test (EE) CG2024A', topicId: 'psa' })];
    renderAt();
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search' }), { target: { value: 'algebra' } });
    expect(screen.getByText('1 set matches “algebra” in every subject.')).toBeInTheDocument();
    const card = screen.getByRole('heading', { level: 3, name: /Algebra/ }).closest('section');
    expect(within(card).getByText('Math')).toBeInTheDocument();
    expect(within(card).getByRole('article')).toHaveTextContent('Algebra · Test');
    expect(screen.getByRole('combobox', { name: 'Topic' })).toBeDisabled();
    // A topic the title doesn't name finds its sets.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'power system' } });
    expect(headings(3)).toEqual(['Power System AnalysisEE']);
    expect(screen.getByRole('article', { name: 'Fault Analysis · Test' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'nothing like it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(6);
  });

  // Six controls stood before the first set (2026-12-29).
  describe('on a phone', () => {
    const media = window.matchMedia;
    beforeEach(() => { window.matchMedia = (query) => ({ matches: query === '(max-width: 639px)', media: query, addEventListener() {}, removeEventListener() {} }); });
    afterEach(() => { window.matchMedia = media; });
    const sheet = () => within(screen.getByRole('dialog', { name: 'Filter sets' }));
    const where = () => screen.getByTestId('where').textContent;

    it('shows the subjects, Search and Filter; what is picked in the sheet stays in view, and a tap takes it off', async () => {
      items = [...big(), exam({ id: 'pw', title: 'Electrical Machinery 2 - Review Problems (EE) P2026L', topicId: 'ee3', mine: { attempts: 1, best: 75, first: 75 } })];
      const { container } = renderAt();
      const filter = await screen.findByRole('button', { name: 'Filter' });
      expect(screen.getByRole('searchbox', { name: 'Search' })).toBeInTheDocument();
      expect(screen.queryByRole('combobox')).toBeNull();
      expect(screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'))).toEqual(['Subject']);
      expect(screen.getByText('11 sets, 1 taken')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Filters on' })).toBeNull();

      fireEvent.click(filter);
      fireEvent.click(sheet().getByRole('radio', { name: 'To take · 10' }));
      fireEvent.change(sheet().getByRole('combobox', { name: 'Review center' }), { target: { value: 'CG2024A' } });
      fireEvent.change(sheet().getByRole('combobox', { name: 'Topic' }), { target: { value: 'ee3' } });
      expect((await axe(document.body, { rules: { region: { enabled: false } } })).violations).toEqual([]);
      fireEvent.click(sheet().getByRole('button', { name: 'Show 2 sets' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(headings(3)).toEqual(['Electrical Machinery 2']);
      expect(screen.getByRole('button', { name: 'Filter · 3' })).toBeInTheDocument();
      expect((await axe(container)).violations).toEqual([]);

      // The topic outlives its center: it is still there among every center's.
      fireEvent.click(screen.getByRole('button', { name: 'Remove filter: CG2024A' }));
      expect(where()).toContain('topic=ee3');
      expect(where()).not.toContain('code=');
      fireEvent.click(screen.getByRole('button', { name: 'Remove filter: To take' }));
      expect(screen.getAllByRole('article')).toHaveLength(3);
      fireEvent.click(screen.getByRole('button', { name: 'Remove filter: Electrical Machinery 2' }));
      expect(headings(3)).toEqual(MODS);
    });

    it('Clear all takes every filter off at once, and a search sets the topic aside', async () => {
      items = [...big(), exam({ id: 'pw', title: 'Electrical Machinery 2 - Review Problems (EE) P2026L', topicId: 'ee3' })];
      renderAt('/exams?tab=assigned&subject=EE&code=P2026L&topic=ee3');
      fireEvent.click(await screen.findByRole('button', { name: 'Filter · 2' }));
      fireEvent.click(sheet().getByRole('button', { name: 'Clear all' }));
      expect(where()).not.toMatch(/code=|topic=/);
      fireEvent.change(sheet().getByRole('combobox', { name: 'Topic' }), { target: { value: 'ee3' } });
      fireEvent.click(sheet().getByRole('button', { name: 'Show 3 sets' }));
      fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'circuits 1' } });
      expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
      expect(headings(3)).toEqual(['Electric Circuits 1EE']);
    });

    it('two picks made before the screen catches up are both kept', async () => {
      items = [...big(), exam({ id: 'own', title: 'Electric Circuits 1 drill (EE)', topicId: 'ee0' })];
      renderAt();
      fireEvent.click(await screen.findByRole('button', { name: 'Filter' }));
      act(() => {
        fireEvent.click(sheet().getByRole('radio', { name: 'By section' }));
        fireEvent.change(sheet().getByRole('combobox', { name: 'Review center' }), { target: { value: 'own' } });
      });
      expect(where()).toContain('view=section');
      expect(where()).toContain('code=own');
    });

    it('a short list keeps its few controls in view', async () => {
      items = big().slice(0, 3);
      renderAt();
      expect(await screen.findByRole('radiogroup', { name: 'Show' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull();
    });
  });

  it('offers an unfinished timed set at the top, wherever it sits', async () => {
    items = big();
    localStorage.setItem('ree_sim_cache', JSON.stringify({
      config: { retake: { kind: 'assigned', assignedExamId: 'a1' } }, questions: [{ id: 'q1' }, { id: 'q2' }], answers: { q1: 'A' }, endTime: Date.now() + 30 * 60 * 1000,
    }));
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue: Algebra - Test (MATH) CG2024A' }));
    expect(simulatorState()).toEqual({ resumeDraft: true });
  });
});

describe('Exams › Assigned, set names', () => {
  const ALG = () => [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg' })];
  const open = () => render(
    <MemoryRouter initialEntries={['/exams?tab=assigned']}>
      <Routes>
        <Route path="/exams" element={<AssignedExamsTab />} />
        <Route path="/simulator" element={<Simulator />} />
      </Routes>
    </MemoryRouter>,
  );

  it('rows name the topic and part', async () => {
    items = ALG();
    open();
    const row = await screen.findByRole('article', { name: 'Algebra · Test' });
    expect(within(row).getByText('CG2024A')).toBeInTheDocument();
    expect(screen.queryByText('Test CG2024A')).toBeNull();
  });

  it('the review center filter keeps one center’s sets, and Own sets the ones with no code', async () => {
    items = [
      ...ALG(),
      exam({ id: 'p1', title: 'Trigonometry - Review Problems (MATH) P2026L', subject: 'Mathematics', topicId: 'trig' }),
      exam({ id: 'o1', title: 'Algebra - Topic Check (MATH)', subject: 'Mathematics', topicId: 'alg' }),
      ...['b', 'c', 'd', 'e'].map((id) => exam({ id, title: `Algebra drill ${id} (MATH) CG2024A`, subject: 'Mathematics', topicId: 'alg' })),
    ];
    open();
    expect(await screen.findByRole('article', { name: 'Trigonometry · Review Problems' })).toBeInTheDocument();
    expect(screen.getByText('P2026L')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: 'Review center' });
    expect([...picker.options].map((o) => o.textContent)).toEqual(['All centers · 7', 'CG2024A · 5', 'P2026L · 1', 'Own sets · 1']);
    fireEvent.change(picker, { target: { value: 'P2026L' } });
    expect(screen.getByRole('article', { name: 'Trigonometry · Review Problems' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Algebra · Test' })).toBeNull();
    expect(screen.queryByRole('article', { name: 'Algebra · Topic Check' })).toBeNull();
    fireEvent.change(picker, { target: { value: 'own' } });
    expect(screen.getByRole('article', { name: 'Algebra · Topic Check' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Trigonometry · Review Problems' })).toBeNull();
  });

  it('the start sheet’s heading is the set’s name', async () => {
    items = ALG();
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: Algebra - Test (MATH) CG2024A' }));
    const sheet = screen.getByRole('dialog', { name: 'Algebra · Test' });
    expect(within(sheet).getByText('Before you start')).toBeVisible();
  });

  it('a row reads name and status on one line, facts on the next', async () => {
    items = ALG();
    open();
    const row = await screen.findByRole('article', { name: 'Algebra · Test' });
    expect(within(row).getByText('Algebra · Test')).toBeInTheDocument();
    expect(within(row).getByText('40 items')).toBeInTheDocument();
    expect(within(row).getByText('2 h 24 min timed')).toBeInTheDocument();
    expect(row).not.toHaveTextContent('or untimed practice');
  });

  it('the start button stretches over the whole row', async () => {
    items = ALG();
    open();
    const row = await screen.findByRole('article', { name: 'Algebra · Test' });
    expect(row).toHaveClass('relative');
    const start = within(row).getByRole('button', { name: 'Start: Algebra - Test (MATH) CG2024A' });
    expect(start.className).toContain("after:absolute");
    expect(start.className).toContain('after:inset-0');
    // No positioned element between the row and its button would clip the overlay.
    expect(start.className).toContain('active:!transform-none');
    expect(start.className).toContain('hover:!filter-none');
    for (let el = start; el && el !== row; el = el.parentElement) expect(el.className).not.toMatch(/(^|\s)(relative|absolute|fixed|sticky)(\s|$)/);
    fireEvent.click(start);
    expect(screen.getByRole('dialog', { name: 'Algebra · Test' })).toBeVisible();
  });

  it('Review last try stays clickable above the stretched row', async () => {
    items = [exam({ mine: { attempts: 2, best: 80, first: 60, lastSessionId: 's9' } })];
    renderTab();
    expect((await screen.findByRole('link', { name: 'Review last try: EE prelim, week 3' })).className).toContain('z-10');
  });

  it('a locked set’s row has no start control', async () => {
    items = [exam({ id: 'l', title: 'Locked one', availability: 'locked' })];
    renderTab();
    const row = (await screen.findByText('Locked one')).closest('article');
    expect(within(row).queryByRole('button')).toBeNull();
    expect(within(row).getByText('Locked')).toBeInTheDocument();
    expect(row.innerHTML).not.toContain('after:inset-0');
  });

  it('a row’s pills sit on the name’s line', async () => {
    items = [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg' })];
    open();
    const row = await screen.findByRole('article', { name: 'Algebra · Test' });
    const line = within(row).getByText('Up next').closest('[data-row-line]');
    expect(line).toContainElement(within(row).getByText('Algebra · Test'));
  });

  it('Continue names the set by its label', async () => {
    items = ALG();
    localStorage.setItem('ree_sim_cache', JSON.stringify({
      config: { retake: { kind: 'assigned', assignedExamId: 'a1' } }, questions: [{ id: 'q1' }, { id: 'q2' }], answers: { q1: 'A' }, endTime: Date.now() + 30 * 60 * 1000,
    }));
    open();
    const strip = (await screen.findByText('Continue where you left off')).parentElement;
    expect(strip).toHaveTextContent('Algebra · Test');
    expect(strip).not.toHaveTextContent('(MATH)');
    expect(within(strip.parentElement).getByRole('button', { name: 'Continue: Algebra - Test (MATH) CG2024A' })).toBeInTheDocument();
  });

  it('no row chip repeats its group’s label, in either view', async () => {
    items = ALG();
    render(
      <MemoryRouter initialEntries={['/exams?tab=assigned&view=section']}>
        <Routes><Route path="/exams" element={<AssignedExamsTab />} /></Routes>
      </MemoryRouter>,
    );
    const row = await screen.findByRole('article', { name: 'Algebra · Test' });
    expect(within(row).queryByText('Algebra', { selector: 'span' })).toBeNull();
    expect(within(row).queryByText('Test or Evaluation')).toBeNull();
    expect(within(row).getByText('40 items')).toBeInTheDocument();
  });

  it('the start sheet shows your best try', async () => {
    items = [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg', mine: { attempts: 2, best: 78, first: 64 } })];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Take again: Algebra - Test (MATH) CG2024A' }));
    expect(within(screen.getByRole('dialog')).getByText('Your best: 78% · 2 tries')).toBeInTheDocument();
  });

  it('the start sheet lists section · topic, items, time, pass mark, then your best try', async () => {
    items = [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg', mine: { attempts: 2, best: 78, first: 64 } })];
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Take again: Algebra - Test (MATH) CG2024A' }));
    const lines = [...within(screen.getByRole('dialog')).getAllByRole('listitem')].map((li) => li.textContent.trim());
    expect(lines[0]).toContain('Test or Evaluation · Algebra');
    expect(lines[1]).toMatch(/items.*Pass mark/);
    expect(lines[2]).toMatch(/when timed/);
    expect(lines[3]).toContain('Your best: 78%');
  });
});

describe('retakeConfig for an assigned exam', () => {
  it('is under the subject most of its questions have; misses from several stay a mix', () => {
    const questions = [{ id: 'a', subject: 'EE' }, { id: 'b', subject: 'ESAS' }, { id: 'c', subject: 'ESAS' }];
    expect(retakeConfig({}, { questions, kind: 'assigned', assigned: { id: 'x1', title: 'T', timeLimitSecs: 600 } }).subject).toBe('ESAS');
    expect(retakeConfig({}, { questions, kind: 'mistakes' }).subject).toBe('Mixed');
  });

  const questions = [{ id: 'q1', subject: 'EE' }];
  it('carries the exam and its time, and names the sitting Assigned', () => {
    const cfg = retakeConfig({ battleId: 'OLD' }, { questions, kind: 'assigned', assigned: { id: 'x1', title: 'T', timeLimitSecs: 600 } });
    expect(cfg.retake).toEqual({ sourceSessionId: null, kind: 'assigned', assignedExamId: 'x1', title: 'T', timeLimitSecs: 600 });
    expect(cfg.battleId).toBeUndefined();
  });
  it('a retake of its misses is an ordinary retake, at the board’s pace', () => {
    const cfg = retakeConfig({ retake: { kind: 'assigned', assignedExamId: 'x1', timeLimitSecs: 600 } }, { questions });
    expect(cfg.retake).toEqual({ sourceSessionId: null, kind: 'retake' });
  });
});
