// src/features/assigned-exams/AssignedExamsTab.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { apiRequest, createMultiplayerBattle } from '../../services/dbQueries';
import AssignedExamsTab from './AssignedExamsTab';
import { __resetAssignedExamList } from './assignedExamsApi';
import { retakeConfig } from '../exams/review/retake';

vi.mock('../../services/dbQueries', () => ({ apiRequest: vi.fn(), createMultiplayerBattle: vi.fn() }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'u1' } }) }));

const exam = (over = {}) => ({
  id: 'x1', title: 'EE prelim, week 3', description: 'Circuits 1 and Machinery 1.', subject: 'EE', itemCount: 40,
  timeLimitSecs: 8640, publishedAt: '2026-11-20T03:00:00Z', mine: null, class: null, ...over,
});
const run = { id: 'x1', title: 'EE prelim, week 3', timeLimitSecs: 8640, questions: [{ id: 'q1', subject: 'EE', subtopic: null, text: 'Find P', options: ['1', '2'], answer: '2', fixedExplanation: 'P = VI' }] };

// The simulator stub shows the router state it was opened with.
function Simulator() {
  return <pre data-testid="simulator-state">{JSON.stringify(useLocation().state)}</pre>;
}
const simulatorState = () => JSON.parse(screen.getByTestId('simulator-state').textContent);
const renderTab = () => render(
  <MemoryRouter initialEntries={['/exams?tab=assigned']}>
    <Routes>
      <Route path="/exams" element={<AssignedExamsTab />} />
      <Route path="/simulator" element={<Simulator />} />
      <Route path="/practice" element={<Simulator />} />
      <Route path="/battle/:id" element={<p>battle lobby</p>} />
      <Route path="/exams/sittings/:id" element={<p>review page</p>} />
    </Routes>
  </MemoryRouter>,
);

let items;
beforeEach(() => {
  __resetAssignedExamList();
  vi.clearAllMocks();
  localStorage.clear();
  items = [exam(), exam({ id: 'x2', title: 'Mixed mock', subject: 'Mixed', mine: { attempts: 2, best: 78, first: 64 }, class: { average: 66, takers: 5 } })];
  apiRequest.mockImplementation(async (url) => (url.endsWith('/questions') ? run : { items }));
});

const T = (subject, topic, count = 10, order = null) => ({ subject, topic, count, order });

describe('Exams › Assigned', () => {
  it('shows each posted set in its module card: kind, size, time, and whether this learner has sat it', async () => {
    renderTab();
    const fresh = (await screen.findByText('EE prelim, week 3')).closest('article');
    expect(within(fresh).getByText('Up next')).toBeInTheDocument();
    expect(fresh).toHaveTextContent('40 items · 2 h 24 min timed, or untimed practice');
    expect(screen.getByRole('progressbar', { name: 'Mixed topics: 0 of 1 sets done' })).toBeInTheDocument();
    expect(within(fresh).getByText('Circuits 1 and Machinery 1.')).toBeInTheDocument();
    expect(within(fresh).getByRole('button', { name: 'Start: EE prelim, week 3' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Mixed/ }));
    const sat = screen.getByText('Mixed mock').closest('article');
    expect(within(sat).getByText('Best 78% · 2 tries')).toBeInTheDocument();
    expect(within(sat).getByText('Class average 66% · 5 took it')).toBeInTheDocument();
    expect(within(sat).getByRole('button', { name: 'Take again: Mixed mock' })).toBeInTheDocument();
  });

  it('puts subjects in tabs and sets in module cards, in syllabus order, each test before its practice', async () => {
    items = [
      exam({ id: 'p1', title: 'Trigonometry - Practice Problems', kind: 'practice-set', subject: 'Mathematics', topics: [T('Mathematics', 'Trigonometry', 120, 2)] }),
      exam({ id: 't1', title: 'Trigonometry - Test', subject: 'Mathematics', topics: [T('Mathematics', 'Trigonometry', 50, 2)] }),
      exam({ id: 'a1', title: 'Algebra - Test', subject: 'Mathematics', topics: [T('Mathematics', 'Algebra', 50, 1)] }),
      exam({ id: 'e1', title: 'Circuits drill', subject: 'EE', topics: [T('EE', 'Circuits')] }),
    ];
    renderTab();
    // Inside its module card a set leads with its short title ("Test"); the full one shows beneath, not only as a tooltip.
    const algebra = (await screen.findByRole('heading', { name: 'Algebra' })).closest('section');
    expect(within(algebra).getByText('Test').closest('article')).toHaveTextContent('Algebra - Test');
    expect(within(screen.getByRole('radiogroup', { name: 'Subject' })).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Math · 3', 'EE · 1']);
    expect(screen.queryByText('Circuits drill')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Algebra', 'Trigonometry']);
    const trig = screen.getByRole('heading', { name: 'Trigonometry' }).closest('section');
    expect(within(trig).getAllByRole('article').map((a) => (a.textContent.includes('Test') ? 'test' : 'practice'))).toEqual(['test', 'practice']);
    expect(within(trig).getAllByRole('article')[1]).toHaveTextContent('40 items · untimed, or 2 h 24 min timed');
    // A practice set opens on untimed practice.
    fireEvent.click(within(trig).getByRole('button', { name: 'Start: Trigonometry - Practice Problems' }));
    expect(within(screen.getByRole('dialog', { name: 'Before you start' })).getByRole('radio', { name: 'Practice' })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    fireEvent.click(screen.getByRole('radio', { name: 'EE · 1' }));
    expect(screen.getByText('Circuits drill')).toBeInTheDocument();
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
      exam({ id: 'p1', title: 'Algebra - Practice Problems', kind: 'practice-set', itemCount: 4, practised: { answered: 4, right: 3 }, topics: [T('Mathematics', 'Algebra', 4, 1)], subject: 'Mathematics' }),
      exam({ id: 'p2', title: 'Algebra - Test', kind: 'exam', itemCount: 50, practised: { answered: 20, right: 15 }, topics: [T('Mathematics', 'Algebra', 50, 1)], subject: 'Mathematics' }),
    ];
    renderTab();
    const practice = (await screen.findByText('Practice Problems')).closest('article');
    expect(practice).toHaveTextContent('Practised 4 of 4 · 75% right');
    expect(screen.getByRole('progressbar', { name: 'Algebra: 1 of 2 sets done' })).toBeInTheDocument();
    expect(within(screen.getByText('Test').closest('article')).getByText('Up next')).toBeInTheDocument();
  });

  it('opens the review of the learner’s last try', async () => {
    items = [exam({ mine: { attempts: 2, best: 80, first: 60, lastSessionId: 's9', lastAt: '2026-11-30T00:00:00Z' } })];
    renderTab();
    fireEvent.click(await screen.findByRole('link', { name: 'Review last try: EE prelim, week 3' }));
    expect(await screen.findByText('review page')).toBeInTheDocument();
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

  it('runs it timed in the simulator with its own time', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    const sheet = screen.getByRole('dialog', { name: 'Before you start' });
    expect(sheet).toHaveTextContent('40 items, numbered as your reviewer set them. Pass mark 70%');
    expect(sheet).toHaveTextContent('Your reviewer sees your first timed attempt');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start timed' }));
    expect(await screen.findByTestId('simulator-state')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/api/assigned-exams/x1/questions', 'GET', null, expect.anything());
    expect(simulatorState().retake).toMatchObject({
      ownerUid: 'u1', kind: 'assigned', assigned: { id: 'x1', title: 'EE prelim, week 3', timeLimitSecs: 8640 },
    });
    expect(simulatorState().retake.questions[0]).toMatchObject({ id: 'q1', question: 'Find P', explanation: 'P = VI', subtopic: 'General' });
  });

  it('practises it untimed, in order, outside the reviewer’s results', async () => {
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Start: EE prelim, week 3' }));
    const sheet = screen.getByRole('dialog', { name: 'Before you start' });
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
      return { items };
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
  // EE: five modules of two sets each; Math: one.
  const MODS = ['Electric Circuits 1', 'Electric Circuits 2', 'Electrical Machinery 1', 'Electrical Machinery 2', 'Electrical Apparatus & Devices'];
  const big = () => [
    ...MODS.flatMap((m, i) => [
      exam({ id: `t${i}`, title: `${m} - Test (EE) CG2026A`, topics: [T('EE', m, 50, 20 + i)] }),
      exam({ id: `p${i}`, title: `${m} - Practice Problems (EE) CG2026A`, kind: 'practice-set', topics: [T('EE', m, 120, 20 + i)] }),
    ]),
    // Taken, so the list opens on EE, the first subject with something to take.
    exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2026A', subject: 'Mathematics', topics: [T('Mathematics', 'Algebra', 50, 1)], mine: { attempts: 1, best: 90, first: 90 } }),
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

  it('folds each module to one line: how far along, and the next set with its Start', async () => {
    items = big();
    items[0] = { ...items[0], mine: { attempts: 1, best: 80, first: 80 } };
    renderAt();
    const circuits = (await screen.findByRole('button', { name: 'Electric Circuits 1' })).closest('section');
    expect(screen.getByRole('button', { name: 'Electric Circuits 1' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(circuits).queryByRole('article')).toBeNull();
    expect(circuits).toHaveTextContent('1 of 2 sets done');
    expect(circuits).toHaveTextContent('Up next: Practice Problems CG2026A');
    fireEvent.click(within(circuits).getByRole('button', { name: 'Start: Electric Circuits 1 - Practice Problems (EE) CG2026A' }));
    expect(screen.getByRole('dialog', { name: 'Before you start' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    // Opening a card shows its sets; Open all opens every one.
    fireEvent.click(screen.getByRole('button', { name: 'Electric Circuits 1' }));
    expect(within(circuits).getAllByRole('article')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }));
    expect(screen.getAllByRole('article')).toHaveLength(10);
    fireEvent.click(screen.getByRole('button', { name: 'Fold all' }));
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('shows one topic from the picker, and keeps the subject and topic in the address', async () => {
    items = big();
    renderAt();
    const picker = await screen.findByRole('combobox', { name: 'Topic' });
    expect([...picker.options].map((o) => o.textContent)).toEqual([
      'All topics · 5', ...MODS.map((m) => `${m} · 0 of 2 done`),
    ]);
    fireEvent.change(picker, { target: { value: 'EE|Electrical Machinery 2' } });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Electrical Machinery 2']);
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.getByTestId('where').textContent).toContain('topic=EE%7CElectrical+Machinery+2');
    // Another subject starts on All topics.
    fireEvent.click(screen.getByRole('radio', { name: 'Math · 1' }));
    expect(screen.getByTestId('where').textContent).toContain('subject=Mathematics');
    expect(screen.getByTestId('where').textContent).not.toContain('topic=');
  });

  it('opens on the subject and topic in the address', async () => {
    items = big();
    renderAt('/exams?tab=assigned&subject=EE&topic=EE%7CElectrical%20Apparatus%20%26%20Devices');
    expect(await screen.findByRole('heading', { level: 3, name: 'Electrical Apparatus & Devices' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('searches every subject by title or topic, naming each card’s subject', async () => {
    items = big();
    renderAt();
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search' }), { target: { value: 'algebra' } });
    expect(screen.getByText('1 set matches “algebra” in every subject.')).toBeInTheDocument();
    const card = screen.getByRole('heading', { level: 3, name: /Algebra/ }).closest('section');
    expect(within(card).getByText('Math')).toBeInTheDocument();
    expect(within(card).getByRole('article')).toHaveTextContent('Algebra - Test (MATH) CG2026A');
    expect(screen.getByRole('combobox', { name: 'Topic' })).toBeDisabled();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'nothing like it' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
  });

  it('offers an unfinished timed set at the top, wherever it sits', async () => {
    items = big();
    localStorage.setItem('ree_sim_cache', JSON.stringify({
      config: { retake: { kind: 'assigned', assignedExamId: 'a1' } }, questions: [{ id: 'q1' }, { id: 'q2' }], answers: { q1: 'A' }, endTime: Date.now() + 30 * 60 * 1000,
    }));
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue: Algebra - Test (MATH) CG2026A' }));
    expect(simulatorState()).toEqual({ resumeDraft: true });
  });
});

describe('retakeConfig for an assigned exam', () => {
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
