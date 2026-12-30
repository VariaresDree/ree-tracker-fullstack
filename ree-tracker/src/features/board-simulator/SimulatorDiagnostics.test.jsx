// Mock results: headlined by the PRC weighted average (what the verdict is
// judged on, and what Past sittings shows) and coloured by the VERDICT — it
// used to band on the raw score, so a 65% showed amber beside "FAILED". A
// battle still waiting on the others gets a proper waiting state (it rendered
// "%" and the raw word "GRADING"), what to work on starts a set, and the sitting
// links to its full review.
import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { expectNoSkippedLevels } from '../../test/headings';

vi.mock('../../components/LatexRenderer', () => ({ default: ({ content }) => <span>{content}</span> }));
vi.mock('../../components/NotificationOptIn', () => ({ default: () => null }));
const fetchMockHistory = vi.fn(() => Promise.resolve([]));
const fetchTodayLoop = vi.fn(() => Promise.resolve(null));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'me' } }) }));
vi.mock('../../services/dbQueries', async (importOriginal) => ({ ...(await importOriginal()), fetchMockHistory: (...a) => fetchMockHistory(...a), fetchTodayLoop: () => fetchTodayLoop() }));

const listAssignedExams = vi.fn(() => Promise.resolve([]));
vi.mock('../assigned-exams/assignedExamsApi', () => ({ listAssignedExams: (...a) => listAssignedExams(...a) }));

vi.mock('../achievements/NewBadgeCard', () => ({ default: () => <p>new badges here</p> }));
const { default: SimulatorDiagnostics } = await import('./SimulatorDiagnostics');
function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}

describe('what comes next', () => {
  const QS = [
    { id: 'a', subject: 'EE', text: 'A?', options: ['1', '2'], answer: '1', userAnswer: '2', userConf: 'LOW' },
    { id: 'b', subject: 'EE', text: 'B?', options: ['1', '2'], answer: '1', userAnswer: '1' },
    { id: 'c', subject: 'EE', text: 'C?', options: ['1', '2'], answer: '1', userAnswer: null },
  ];
  const results = (engine, props = {}) => render(
    <MemoryRouter>
      <SimulatorDiagnostics session={{ ...session({ verdict: 'PASSED', score: 80, generalAverage: 80, sessionId: 's1' }), questions: QS }} engine={engine} {...props} />
    </MemoryRouter>,
  );
  const engine = () => ({ config: { timeLimitMins: 60 }, resetToSetup: vi.fn(), startSimulation: vi.fn() });

  it('a new badge comes just under the score, a battle’s too, and not while others are still answering', () => {
    results(engine());
    const card = screen.getByText('new badges here');
    expect(card.compareDocumentPosition(screen.getByRole('heading', { name: /By (sub)?(topic|subject)|What to work on/i })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    results(engine(), { isBattle: true });
    expect(screen.getByText('new badges here')).toBeInTheDocument();
    cleanup();
    render(<MemoryRouter><SimulatorDiagnostics session={{ ...session({ pending: true, totalItems: 3 }), questions: QS }} engine={engine()} isBattle /></MemoryRouter>);
    expect(screen.queryByText('new badges here')).toBeNull();
  });

  it('retakes just the ones missed, without the old answers', () => {
    const e = engine();
    results(e);
    fireEvent.click(screen.getByRole('button', { name: /Retake missed \(2\)/ }));
    const cfg = e.startSimulation.mock.calls[0][0];
    expect(cfg).toMatchObject({ source: 'retake', count: 2, subject: 'EE', retake: { sourceSessionId: 's1' } });
    expect(cfg.retakeQuestions.map((q) => q.id)).toEqual(['a', 'c']);
    expect(cfg.retakeQuestions[0].userAnswer).toBeUndefined();
  });

  it('an assigned exam is titled by its name and says how the class did', async () => {
    listAssignedExams.mockResolvedValueOnce([{ id: 'x1', class: { average: 64, takers: 12 } }]);
    results({ ...engine(), config: { retake: { kind: 'assigned', assignedExamId: 'x1', title: 'EE prelim, week 3' } } });
    expect(screen.getByRole('heading', { level: 1, name: 'EE prelim, week 3' })).toBeInTheDocument();
    expect(await screen.findByText('Class average 64% · 12 took it.')).toBeInTheDocument();
    expect(listAssignedExams).toHaveBeenCalledWith({ fresh: true });
  });

  it('an ESAS exam that reuses an EE question still reads as one subject, and practises only ESAS topics', () => {
    const q = (id, subject, subtopic, userAnswer) => ({ ...QS[0], id, subject, subtopic, answer: 'A', userAnswer });
    const qs = [q('a', 'ESAS', 'Fluid Mechanics', 'A'), q('b', 'ESAS', 'Fluid Mechanics', 'B'), q('c', 'ESAS', 'Thermodynamics', 'A'), q('d', 'EE', 'Electromagnetism', 'B')];
    const e = { ...engine(), config: { retake: { kind: 'assigned', assignedExamId: 'x1', title: 'ESAS Weekly Exam 2 (ESAS) CG2024A' } } };
    render(<MemoryRouter><SimulatorDiagnostics session={{ ...session({ verdict: 'FAILED', score: 50, generalAverage: 50, sessionId: 's1' }), questions: qs }} engine={e} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'By topic' })).toBeInTheDocument();
    expect(screen.queryByText('Not asked')).toBeNull();
    expect(screen.getByRole('button', { name: 'Practise your weakest topic' })).toBeInTheDocument();
    expect(screen.getByText('20 questions from the bank on Fluid Mechanics.')).toBeInTheDocument();
  });

  it('a one-subject assigned set reads as a score against the pass mark, by subtopic, with its own ways on', async () => {
    const e = { ...engine(), config: { retake: { kind: 'assigned', assignedExamId: 'x1', title: 'Circuits - Test (EE)', timeLimitSecs: 3600 } } };
    const qs = QS.map((q, i) => ({ ...q, subtopic: 'Electric Circuits 1', subtopicName: i === 0 ? 'Nodal Analysis' : 'Ohm’s Law' }));
    render(
      <MemoryRouter initialEntries={['/simulator']}>
        <Routes>
          <Route path="/simulator" element={<SimulatorDiagnostics session={{ ...session({ verdict: 'FAILED', score: 33, generalAverage: 33, sessionId: 's1' }), questions: qs }} engine={e} />} />
          <Route path="/exams" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getAllByText('33%').length).toBeGreaterThan(0);
    expect(screen.getByText(/Score · pass mark 70%/)).toBeInTheDocument();
    expect(screen.getByText('Under the 70% pass mark.')).toBeInTheDocument();
    expect(screen.queryByText('Not asked')).toBeNull();
    const by = screen.getByRole('heading', { name: 'By subtopic' }).closest('section, div');
    expect(by).toHaveTextContent('Nodal Analysis');
    expect(by).toHaveTextContent('0 of 1');
    expect(by).toHaveTextContent('1 of 2');
    expect(screen.queryByRole('button', { name: 'Take another' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take it again' }));
    expect(e.startSimulation.mock.calls[0][0]).toMatchObject({ count: 3, retake: { kind: 'assigned', assignedExamId: 'x1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Back to Assigned' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=assigned');
  });

  it('a whole-subject set reads by topic, weakest first, each opening to its subtopics', () => {
    const e = { ...engine(), config: { retake: { kind: 'assigned', assignedExamId: 'x1', title: 'EE Weekly Exam 1 (EE)', timeLimitSecs: 3600 } } };
    const item = (id, subtopic, subtopicName, right) => ({ id, subject: 'EE', subtopic, subtopicName, answer: 'A', userAnswer: right ? 'A' : 'B' });
    const qs = [item('1', 'Machines', 'Slip', true), item('2', 'Machines', 'Starting', true), item('3', 'Circuits', 'Nodal', false), item('4', 'Circuits', 'Mesh', true)];
    render(<MemoryRouter><SimulatorDiagnostics session={{ ...session({ verdict: 'PASSED', score: 75, generalAverage: 75, sessionId: 's1' }), questions: qs }} engine={e} /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'By topic' })).toBeInTheDocument();
    const topics = [...document.querySelectorAll('summary')];
    expect(topics.map((t) => t.textContent)).toEqual(['Circuits1 of 2', 'Machines2 of 2']);
    expect(screen.getByRole('list', { name: 'Circuits, by subtopic', hidden: true })).toHaveTextContent('Nodal0 of 1Mesh1 of 1');
    // Circuits is under the pass mark: more questions on it, one tap away.
    expect(screen.getByText('20 questions from the bank on Circuits.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise your weakest topic' })).toBeInTheDocument();
  });

  it('a part of an exam is named, says it is no try, and is taken again as a part', () => {
    const e = { ...engine(), config: { retake: { kind: 'part', title: 'EE Refresher 3 · items 1–50', timeLimitSecs: 3600 } } };
    const qs = QS.map((q) => ({ ...q, subtopic: 'Electric Circuits 1' }));
    render(<MemoryRouter><SimulatorDiagnostics session={{ ...session({ verdict: 'PASSED', score: 80, generalAverage: 80, sessionId: 's1' }), questions: qs }} engine={e} /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: 'EE Refresher 3 · items 1–50' })).toBeInTheDocument();
    expect(screen.getByText(/doesn’t set your place or count for your reviewer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Take it again' }));
    const cfg = e.startSimulation.mock.calls[0][0];
    expect(cfg.retake).toMatchObject({ kind: 'part', title: 'EE Refresher 3 · items 1–50', timeLimitSecs: 3600 });
    expect(cfg.retake.assignedExamId).toBeUndefined();
  });

  it('takes another from setup', () => {
    const e = engine();
    results(e);
    fireEvent.click(screen.getByRole('button', { name: 'Take another' }));
    expect(e.resetToSetup).toHaveBeenCalled();
  });

  it('a battle points to its room for places and a rematch, not a retake', () => {
    const e = { ...engine(), config: { battleId: 'ABC123' } };
    results(e, { isBattle: true });
    expect(screen.getByRole('link', { name: /Places and rematch/ })).toHaveAttribute('href', '/battle/ABC123');
    expect(screen.queryByRole('button', { name: /Retake missed/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Take another' })).toBeNull();
  });

  it('a battle leads with your place, and says a late one wasn’t rated', () => {
    const show = (me) => results({ ...engine(), config: { battleId: 'ABC123' } }, { isBattle: true, battle: { participants: [], sittingSaved: true, results: [{ id: 'ana', placement: 1 }, { id: 'me', placement: 2, ...me }] } });
    show({ elo: { delta: -4.6 } });
    expect(screen.getByText('2nd of 2').closest('p')).toHaveTextContent('2nd of 2 · rating −5');
    cleanup();
    show({ late: true, elo: { delta: 0 } });
    expect(screen.getByText('2nd of 2').closest('p')).toHaveTextContent('2nd of 2 · joined late, not rated');
  });

  it('the full board’s last section has its own way out', () => {
    results(engine(), { onExit: vi.fn(), headingLevel: 2 });
    expect(screen.queryByRole('button', { name: 'Take another' })).toBeNull();
  });
});

describe('a sitting the clock submitted', () => {
  const show = (diagnostics) => render(
    <MemoryRouter><SimulatorDiagnostics session={session(diagnostics)} engine={{ resetToSetup: vi.fn() }} /></MemoryRouter>,
  );
  it('says time ran out', () => {
    show({ timedOut: true, verdict: 'PASSED', score: 80, generalAverage: 80 });
    expect(screen.getByText('Time ran out, so your answers were submitted.')).toBeInTheDocument();
  });
  it('says nothing when submitted by hand', () => {
    show({ verdict: 'PASSED', score: 80, generalAverage: 80 });
    expect(screen.queryByText(/Time ran out/)).toBeNull();
  });
});

const session = (diagnostics) => ({
  diagnostics: {
    totalItems: 100, correctItems: 75, timeTakenSecs: 3600, unansweredItems: 2,
    subjectScores: { Math: 40, ESAS: 90, EE: 85 },
    chronoAnomalies: [], blindSpots: [],
    ...diagnostics,
  },
  questions: [],
});

function PracticeProbe() {
  const loc = useLocation();
  const preset = loc.state?.preset;
  return <p>practice with {preset?.drillTopic || [preset?.subject, ...(preset?.topics || [])].join(', ')}</p>;
}

const renderIt = (d, props = {}, questions = []) => render(
  <MemoryRouter initialEntries={['/simulator']}>
    <Routes>
      <Route path="/simulator" element={<SimulatorDiagnostics session={{ ...session(d), questions }} engine={{ resetToSetup: vi.fn() }} {...props} />} />
      <Route path="/practice" element={<PracticeProbe />} />
    </Routes>
  </MemoryRouter>,
);

describe('SimulatorDiagnostics', () => {
  it('leads with the weighted average, coloured by the verdict, the raw score beside it', () => {
    renderIt({ score: 75, generalAverage: 76.25, verdict: 'CONDITIONAL PASS' });
    const headline = screen.getByText('76.3%');
    expect(headline.getAttribute('style')).toContain('var(--color-reeAmber-text)');
    expect(screen.getByText('General weighted average', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument(); // the raw score tile
    expect(screen.getByText('CONDITIONAL PASS')).toBeInTheDocument();
  });

  it('colours a FAILED sitting red', () => {
    renderIt({ score: 65, generalAverage: 64.5, verdict: 'FAILED' });
    expect(screen.getByText('64.5%').getAttribute('style')).toContain('var(--accent-danger)');
  });

  it('has one heading at the page level', () => {
    renderIt({ score: 75, generalAverage: 76.25, verdict: 'PASSED' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  // Under the full-board result the title is an h2 ("Last section"), and its
  // sections were h2s beside it: a flat outline.
  it.each([1, 2])('at heading level %i, its sections sit one level below the title', (headingLevel) => {
    const pacingItems = [{ order: 1, subject: 'EE', timeSpentMs: 400_000, text: 'Slow one' }, { order: 2, subject: 'EE', timeSpentMs: 60_000, text: 'Quick one' }];
    const { container } = renderIt({ score: 75, generalAverage: 76.25, verdict: 'PASSED', pacingItems }, { headingLevel });
    const sections = screen.getAllByRole('heading', { level: headingLevel + 1 }).map((h) => h.textContent);
    expect(sections).toEqual(expect.arrayContaining(['By subject', 'Pacing', 'What to work on']));
    expectNoSkippedLevels(container);
  });

  it('a battle waiting on someone who left says when the results are due, then offers to check', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const resultsBy = Date.now() + 120_000;
      const onCheckResults = vi.fn();
      renderIt({ pending: true, score: null, correctItems: null, resultsBy }, { isBattle: true, onCheckResults, battle: { participants: [{ id: 'x', displayName: 'Ben' }] } });
      const time = new Date(resultsBy).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      expect(screen.getByText(/^Places by/)).toHaveTextContent(`Places by ${time} at the latest, even if someone has left.`);
      expect(screen.queryByRole('button', { name: 'Check for results' })).not.toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(121_000);
      fireEvent.click(await screen.findByRole('button', { name: 'Check for results' }));
      expect(onCheckResults).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a battle waiting on the others says so, with no score yet', () => {
    renderIt({ pending: true, score: null, verdict: null, correctItems: null }, { isBattle: true, submitPending: true });
    expect(screen.getByText('Waiting for the other players')).toBeInTheDocument();
    expect(screen.getByText(/Reconnecting to send your answers/)).toBeInTheDocument();
    expect(screen.queryByText('GRADING')).not.toBeInTheDocument();
    expect(screen.queryByText(/^%$/)).not.toBeInTheDocument();
  });

  // In 9 of the first 22 battles the first to finish waited 17 minutes or more on a blank screen.
  it('a battle waiting on the others gives your score, who is still answering, and Today’s loop', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fetchTodayLoop.mockClear().mockResolvedValue({ items: [{ id: 'q' }] });
      const participants = [
        { id: 'a', displayName: 'Ana', finished: true }, { id: 'b', displayName: 'Ben', connected: true },
        { id: 'c', displayName: 'Carla', connected: true }, { id: 'd', displayName: 'Dan', connected: false }, { id: 'e', displayName: 'Eve', finished: true },
      ];
      renderIt({ pending: true, score: 75, correctItems: 15, totalItems: 20 }, { isBattle: true, battle: { participants } });
      expect(screen.getByText('15 / 20')).toBeInTheDocument();
      expect(screen.getByText('2 of 5 finished')).toBeInTheDocument();
      expect(screen.getByText('Ben and Carla still answering, Dan offline.')).toBeInTheDocument();
      expect(screen.queryByText('new badges here')).not.toBeInTheDocument();
      // Asked for a little later: the places come first.
      expect(fetchTodayLoop).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3100);
      const button = await screen.findByRole('button', { name: 'Do Today’s loop while you wait' });
      await vi.waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      expect(screen.getByText(/^practice with/)).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it('with the loop done, it is ten questions; and not before your answers are sent', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fetchTodayLoop.mockResolvedValue({ items: [] });
      renderIt({ pending: true, score: 75, correctItems: 15, totalItems: 20 }, { isBattle: true, submitPending: true });
      await vi.advanceTimersByTimeAsync(3100);
      expect(await screen.findByRole('button', { name: 'Do ten questions while you wait' })).toBeDisabled();
    } finally { vi.useRealTimers(); }
  });

  it('with the places out: yours, and badges only once your statistics are saved', () => {
    const results = [{ id: 'x', placement: 1 }, { id: 'me', placement: 2 }];
    const over = { score: 75, generalAverage: 75, verdict: 'PASSED' };
    renderIt(over, { isBattle: true, battle: { results, sittingSaved: false } });
    expect(screen.getByText('2nd of 2')).toBeInTheDocument();
    expect(screen.getByText(/statistics are being saved/)).toBeInTheDocument();
    expect(screen.queryByText('new badges here')).not.toBeInTheDocument();
    cleanup();
    renderIt(over, { isBattle: true, battle: { results, sittingSaved: true } });
    expect(screen.getByText('new badges here')).toBeInTheDocument();
    expect(screen.queryByText(/statistics are being saved/)).not.toBeInTheDocument();
  });

  describe('on one subject', () => {
    const math = (n, right) => ({ id: `m${n}`, subject: 'Mathematics', subtopic: 'Algebra', answer: 'A', userAnswer: right ? 'A' : 'B' });
    const four = [math(1, true), math(2, false), math(3, false), math(4, false)];
    const low = { score: 25, generalAverage: 25, verdict: 'FAILED', subjectScores: { Math: 25, ESAS: null, EE: null } };

    // The winner of a Mathematics battle was told "FAILED", in red, by the board's three-subject rule.
    it('a battle gives the score and the place, not the board’s verdict', () => {
      renderIt(low, { isBattle: true, battle: { results: [{ id: 'me', placement: 1 }, { id: 'x', placement: 2 }], sittingSaved: true } }, four);
      expect(screen.getByText('1st of 2')).toBeInTheDocument();
      expect(screen.getByText('Score · pass mark 70%')).toBeInTheDocument();
      expect(screen.queryByText('FAILED')).toBeNull();
      expect(screen.queryByText(/weighted average/)).toBeNull();
      expect(screen.queryByText('Not asked')).toBeNull();
      expect(screen.getByRole('heading', { name: 'What to work on' })).toBeInTheDocument();
    });

    it('a mock is read against the pass mark, and still against the last one', async () => {
      fetchMockHistory.mockResolvedValueOnce([
        { id: 'now', date: '2026-12-31T00:00:00Z', kind: 'subject', isPrcStandard: false, targetSubject: 'Mathematics', score: 25, generalAverage: 25, subjectScores: { Mathematics: 25 } },
        { id: 'old', date: '2026-12-20T00:00:00Z', kind: 'subject', isPrcStandard: false, targetSubject: 'Mathematics', score: 15, generalAverage: 15, subjectScores: { Mathematics: 15 } },
      ]);
      renderIt({ ...low, sessionId: 'now' }, {}, four);
      expect(screen.getByText('Under the 70% pass mark.')).toBeInTheDocument();
      expect(screen.queryByText('FAILED')).toBeNull();
      expect(await screen.findByText(/Against your last sitting like this, on Dec 20: up 10 points\./)).toBeInTheDocument();
    });

    it('two subjects still get the board’s verdict', () => {
      renderIt(low, { isBattle: true }, [...four, { id: 'e', subject: 'EE', subtopic: 'Protection', answer: 'A', userAnswer: 'A' }]);
      expect(screen.getByText('FAILED')).toBeInTheDocument();
    });
  });

  describe('what to work on', () => {
    const failed = { score: 50, generalAverage: 50, verdict: 'FAILED' };
    const item = (subject, subtopic, right, userConf) => ({ id: `${subtopic}${right}`, subject, subtopic, answer: 'A', userAnswer: right ? 'A' : 'B', userConf });
    const EE = ['Power System Analysis', 'Electromagnetism', 'Electric Circuits 1', 'Electric Circuits 2', 'Electrical Machinery 1'];
    const shortMock = [...EE.map((t) => item('EE', t, false)), item('EE', 'Industrial Electronics', true), item('ESAS', 'Fluid Mechanics', false), item('Mathematics', 'Algebra', false), item('Mathematics', 'Calculus 1', true)];

    it('starts a short mock’s learner on the subject that cost the most, not on every topic missed', () => {
      renderIt(failed, {}, shortMock);
      expect(screen.getByText(/^Start with/)).toHaveTextContent('Start with EE: 1 of 6 right, and it is 45% of the board.');
      expect(screen.getByText(/take them as a hint/)).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Drill / })).toHaveLength(5);
      fireEvent.click(screen.getByRole('button', { name: 'Show all 7' }));
      expect(screen.getAllByRole('button', { name: /^Drill / })).toHaveLength(7);
      fireEvent.click(screen.getByRole('button', { name: 'Practise 3 EE topics' }));
      expect(screen.getByText('practice with EE, Power System Analysis, Electric Circuits 1, Electric Circuits 2')).toBeInTheDocument();
    });

    it('opens a drill on one topic, with the score that put it there; one subject isn’t compared', () => {
      renderIt(failed, {}, [item('EE', 'Electromagnetism', false), item('EE', 'Electromagnetism', true), item('EE', 'Electric Circuits 1', true)]);
      expect(screen.queryByText(/^Start with/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Practise your weakest topic' })).toBeInTheDocument();
      expect(screen.getByText('1 of 2 right')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Drill Electromagnetism' }));
      expect(screen.getByText('practice with Electromagnetism')).toBeInTheDocument();
    });

    it('isn’t said twice for an assigned set, which has its topics above', () => {
      const engine = { config: { retake: { kind: 'assigned', assignedExamId: 'x1', title: 'EE Weekly Exam 1 (EE)' } }, resetToSetup: vi.fn() };
      renderIt(failed, { engine }, shortMock.filter((q) => q.subject === 'EE'));
      expect(screen.getByRole('heading', { name: 'By topic' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'What to work on' })).toBeNull();
      expect(screen.getAllByRole('button', { name: /^Practise your/ })).toHaveLength(1);
    });

    // Three answers in four in a battle carry no rating, and the card said
    // "Your confidence matched your results on every question" all the same.
    it.each([
      ['nothing was rated', 'UNRATED', /You didn’t mark how sure you were of any answer/],
      ['some were, and none of the sure ones was wrong', 'LOW', /nothing you marked High was wrong, of the 9 answers you rated/],
    ])('blind spots say so when %s', (_, conf, words) => {
      renderIt(failed, {}, shortMock.map((q) => ({ ...q, userConf: conf })));
      expect(screen.getByText(words)).toBeInTheDocument();
      expect(screen.queryByText(/matched your results/)).toBeNull();
    });
  });

  it('links to the full review of the sitting', () => {
    renderIt({ score: 80, generalAverage: 80, verdict: 'PASSED', sessionId: 'sess-42' });
    expect(screen.getByRole('link', { name: /Review every item/ })).toHaveAttribute('href', '/exams/sittings/sess-42');
  });
});

describe('the debrief: against the last sitting, and the two halves', () => {
  const blended = (id, date, generalAverage, subjectScores) => ({ id, date, kind: 'blended', isPrcStandard: false, targetSubject: 'BLENDED', score: 60, generalAverage, subjectScores });
  const history = [
    blended('now', '2026-11-14T02:00:00Z', 66.4, { Mathematics: 40, ESAS: 90, EE: 85 }),
    blended('before', '2026-11-03T02:00:00Z', 62.2, { Mathematics: 40, ESAS: 95, EE: 77 }),
  ];

  it('says how each subject and the average moved since the last sitting like it', async () => {
    fetchMockHistory.mockResolvedValueOnce(history);
    renderIt({ score: 66, generalAverage: 66.4, verdict: 'FAILED', sessionId: 'now' });
    expect(await screen.findByText('up 4.2 points overall')).toBeInTheDocument();
    expect(screen.getByText(/Against your last sitting like this, on Nov 3/)).toBeInTheDocument();
    expect(screen.getByText('Up 8 from last time')).toBeInTheDocument();
    expect(screen.getByText('Down 5 from last time')).toBeInTheDocument();
    expect(screen.getByText('Level from last time')).toBeInTheDocument();
  });

  it('a first sitting of its format, and a battle, compare with nothing', async () => {
    fetchMockHistory.mockResolvedValueOnce([history[0]]);
    const first = renderIt({ score: 66, generalAverage: 66.4, verdict: 'FAILED', sessionId: 'now' });
    await vi.waitFor(() => expect(fetchMockHistory).toHaveBeenCalled());
    expect(screen.queryByText(/Against your last sitting/)).toBeNull();
    first.unmount();

    fetchMockHistory.mockClear();
    renderIt({ score: 66, generalAverage: 66.4, verdict: 'FAILED', sessionId: 'now' }, { isBattle: true });
    expect(fetchMockHistory).not.toHaveBeenCalled();
  });

  it('says when the second half of the paper fell away', () => {
    const questions = Array.from({ length: 20 }, (_, i) => ({ id: `q${i}`, subject: 'EE', text: `Q${i}`, options: ['A', 'B'], answer: 'A', userAnswer: i < 8 || (i >= 10 && i < 15) ? 'A' : 'B' }));
    render(
      <MemoryRouter>
        <SimulatorDiagnostics session={{ ...session({ verdict: 'FAILED', score: 65, generalAverage: 65 }), questions }} engine={{ resetToSetup: vi.fn() }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Your second half was 30 points lower than your first (50% against 80%).')).toBeInTheDocument();
  });
});
