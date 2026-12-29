// src/features/assigned-exams/admin/AssignedExamsAdmin.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { apiRequest } from '../../../services/dbQueries';
import AssignedExamsAdmin from './AssignedExamsAdmin';

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));
vi.mock('./ExamBuilder', () => ({ default: ({ examId }) => <p>builder {String(examId)}</p> }));
vi.mock('./ExamResults', () => ({ default: ({ examId }) => <p>results {examId}</p> }));
vi.mock('./PackImport', () => ({ default: () => <p>pack import</p> }));
vi.mock('./SectionsManager', () => ({ default: () => <p>sections screen</p> }));
vi.mock('./ProofreadSet', () => ({ default: ({ examId, onBack }) => <><p>proof {examId}</p><button type="button" onClick={onBack}>Back to the list</button></> }));

const SECTIONS = [
  { id: 'preboard', name: 'Preboard', mode: 'timed', sortOrder: 0 },
  { id: 'test-or-evaluation', name: 'Test or Evaluation', mode: 'timed', sortOrder: 1 },
  { id: 'practice-problems', name: 'Practice Problems', mode: 'practice', sortOrder: 2 },
  { id: 'topic-check', name: 'Topic Check', mode: 'timed', sortOrder: 3 },
];
const SYLLABUS = [
  { id: 'c1', subject: 'EE', name: 'Electric Circuits 1', sortOrder: 1 },
  { id: 'psa', subject: 'EE', name: 'Power System Analysis', sortOrder: 16 },
  { id: 'prot', subject: 'EE', name: 'Power System Protection', sortOrder: 17 },
  { id: 'alg', subject: 'Mathematics', name: 'Algebra', sortOrder: 1 },
  { id: 'trig', subject: 'Mathematics', name: 'Trigonometry', sortOrder: 2 },
];

const exam = (over = {}) => ({
  id: 'x1', title: 'EE prelim', subject: 'EE', itemCount: 40, timeLimitSecs: 8640, status: 'draft',
  publishedAt: null, updatedAt: '2026-11-20T03:00:00Z', sectionId: 'test-or-evaluation', topicId: 'c1', sortOrder: 0, ...over,
});

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}
const renderAt = (url = '/admin?tab=exams') => render(
  <MemoryRouter initialEntries={[url]}><AssignedExamsAdmin /><Where /></MemoryRouter>,
);
const cardOf = (name) => screen.getByRole('heading', { level: 3, name }).closest('section');
// A card's groups (sections in a topic, topics in a section): lists named by their label.
const groups = (scope) => within(scope).getAllByRole('list').filter((l) => l.hasAttribute('aria-labelledby'))
  .map((l) => document.getElementById(l.getAttribute('aria-labelledby')).textContent);
const patches = () => apiRequest.mock.calls.filter((c) => c[1] === 'PATCH').map((c) => [c[0], c[2]]);

let items;
beforeEach(() => {
  vi.clearAllMocks();
  items = [exam(), exam({ id: 'x2', title: 'Circuits mock', status: 'published', publishedAt: '2026-11-18T03:00:00Z' })];
  apiRequest.mockImplementation(async (url, method, body) => {
    if (method === 'GET') return { items, sections: SECTIONS, syllabus: SYLLABUS };
    if (method === 'PATCH' && url.endsWith('/arrange')) {
      return { items: body.ids.map((id, i) => ({ ...items.find((e) => e.id === id), ...('sectionId' in body && body.sectionId !== undefined ? { sectionId: body.sectionId } : {}), ...('topicId' in body && body.topicId !== undefined ? { topicId: body.topicId } : {}), ...(body.keepOrder ? {} : { sortOrder: i }) })) };
    }
    if (method === 'PATCH') return body.ids ? { items: body.ids.map((id) => ({ id, status: body.status })) } : { item: body };
    return { success: true };
  });
});

describe('AssignedExamsAdmin', () => {
  it('lists drafts and published sets with their size, time and subject', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    expect(within(draft).getByText('Draft')).toBeInTheDocument();
    expect(draft).toHaveTextContent('40 items2 h 24 min timed');
    const live = screen.getByText('Circuits mock').closest('li');
    expect(within(live).getByText('Published')).toBeInTheDocument();
    // Unpublish waits under More; Results is on the row.
    expect(within(live).queryByRole('button', { name: 'Unpublish' })).toBeNull();
    expect(within(live).getByRole('button', { name: 'Results' })).toBeInTheDocument();
    fireEvent.click(within(live).getByRole('button', { name: 'More for Circuits mock' }));
    expect(within(live).getByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
    // Printing goes through the learners' start sheet, opened on Print.
    expect(within(live).getByRole('link', { name: 'Print Circuits mock' }).getAttribute('href')).toMatch(/^\/exams\?tab=assigned&start=[^&]+&how=print$/);
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    expect(within(draft).queryByRole('link', { name: /^Print/ })).toBeNull();
  });

  it('follows the syllabus: the whole subject first, then each topic in order, its sets under their sections', async () => {
    items = [
      exam({ id: 'fa-p', title: 'Fault Analysis - Practice Problems (EE) CG2024A', sectionId: 'practice-problems', topicId: 'psa' }),
      exam({ id: 'fa-t', title: 'Fault Analysis - Test (EE) CG2024A', topicId: 'psa' }),
      exam({ id: 'pre', title: 'EE Preboard 1 (EE) CG2024A', sectionId: 'preboard', topicId: null }),
      exam({ id: 'dc', title: 'DC Circuits - Test (EE) CG2024A' }),
      exam({ id: 'm1', title: 'Algebra - Test (MATH)', subject: 'Mathematics', topicId: 'alg' }),
    ];
    renderAt('/admin?tab=exams&subject=EE');
    await screen.findByText('Fault Analysis · Practice Problems');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Whole subject', 'Electric Circuits 1', 'Power System Analysis']);
    expect(groups(cardOf('Power System Analysis'))).toEqual(['Test or Evaluation · 1', 'Practice Problems · 1']);
    // A topic with no set yet still shows, in one line.
    expect(screen.getByText(/No sets yet:/).parentElement).toHaveTextContent('No sets yet: Power System Protection');
    expect(screen.queryByText('Algebra - Test (MATH)')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Math · 1' }));
    expect(screen.getByText('Algebra · Test')).toBeInTheDocument();
    expect(screen.getByText(/No sets yet:/).parentElement).toHaveTextContent('No sets yet: Trigonometry');
  });

  it('arranges by section instead, keeping the choice in the address', async () => {
    items = [
      exam({ id: 'fa-t', title: 'Fault Analysis - Test (EE) CG2024A', topicId: 'psa' }),
      exam({ id: 'pre', title: 'EE Preboard 1 (EE) CG2024A', sectionId: 'preboard', topicId: null }),
      exam({ id: 'dc', title: 'DC Circuits - Test (EE) CG2024A' }),
    ];
    renderAt();
    fireEvent.click(await screen.findByRole('radio', { name: 'By section' }));
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Preboard', 'Test or Evaluation']);
    expect(groups(cardOf('Test or Evaluation'))).toEqual(['Electric Circuits 1 · 1', 'Power System Analysis · 1']);
    expect(screen.getByTestId('where')).toHaveTextContent('view=section');
    expect(screen.queryByText(/No sets yet/)).toBeNull();
  });

  it('moves a set to another section or topic from its More, keeping its place', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    expect(within(within(draft).getByLabelText('Topic')).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Whole subject', 'Electric Circuits 1', 'Power System Analysis', 'Power System Protection']);
    fireEvent.change(within(draft).getByLabelText('Section'), { target: { value: 'practice-problems' } });
    await waitFor(() => expect(patches()).toEqual([
      ['/api/admin/assigned-exams/arrange', { ids: ['x1'], sectionId: 'practice-problems', topicId: undefined, keepOrder: true }],
    ]));
    expect(toast.success).toHaveBeenCalledWith('Moved to Practice Problems.');
    expect(await screen.findByRole('list', { name: 'Practice Problems · 1' })).toBeInTheDocument();

    const row = screen.getByText('EE prelim').closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'More for EE prelim' }));
    fireEvent.change(within(row).getByLabelText('Topic'), { target: { value: '' } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Moved to the whole subject.'));
    expect(patches()[1][1]).toMatchObject({ ids: ['x1'], topicId: null, keepOrder: true });
    expect(await screen.findByRole('heading', { level: 3, name: 'Whole subject' })).toBeInTheDocument();
  });

  it('arranges a card: moves a set down and saves the order, or moves ticked sets elsewhere', async () => {
    items = [
      exam({ id: 'a', title: 'A - Test', topicId: 'psa' }),
      exam({ id: 'b', title: 'B - Test', topicId: 'psa' }),
      exam({ id: 'c', title: 'C - Test', topicId: 'psa' }),
    ];
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'More for Power System Analysis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    const card = cardOf('Power System Analysis');
    expect(within(card).getByRole('button', { name: 'Save order' })).toBeDisabled();
    fireEvent.click(within(card).getByRole('button', { name: 'Move down: A - Test' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Save order' }));
    await waitFor(() => expect(patches()).toEqual([['/api/admin/assigned-exams/arrange', { ids: ['b', 'a', 'c'], sectionId: undefined, topicId: undefined }]]));
    expect(toast.success).toHaveBeenCalledWith('Order saved. Learners see the same order.');
    await waitFor(() => expect(within(cardOf('Power System Analysis')).queryByRole('button', { name: 'Save order' })).toBeNull());
    expect(within(cardOf('Power System Analysis')).getAllByRole('listitem').map((li) => li.textContent.slice(0, 8))).toEqual(['DraftB ·', 'DraftA ·', 'DraftC ·']);

    fireEvent.click(screen.getByRole('button', { name: 'More for Power System Analysis' }));
    fireEvent.click(screen.getByRole('button', { name: 'Arrange' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'C · Test' }));
    fireEvent.change(screen.getByLabelText(/to section/), { target: { value: 'topic-check' } });
    fireEvent.click(screen.getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(patches()[1]).toEqual(['/api/admin/assigned-exams/arrange', { ids: ['c'], sectionId: 'topic-check', keepOrder: true }]));
    expect(await screen.findByRole('list', { name: 'Topic Check' })).toBeInTheDocument();
  });

  it('publishes a draft for every learner', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(within(draft).getByText('Published')).toBeInTheDocument());
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x1', 'PATCH', { status: 'published' }, expect.anything());
    expect(toast.success).toHaveBeenCalledWith('Published for every learner.');
  });

  it('locks a published set so learners see it but can’t start it, and unlocks it', async () => {
    renderAt();
    const live = (await screen.findByText('Circuits mock')).closest('li');
    const draft = screen.getByText('EE prelim').closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    expect(within(draft).queryByRole('button', { name: 'Lock' })).toBeNull();
    fireEvent.click(within(live).getByRole('button', { name: 'More for Circuits mock' }));
    fireEvent.click(within(live).getByRole('button', { name: 'Lock' }));
    await waitFor(() => expect(within(live).getByText('Locked')).toBeInTheDocument());
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x2', 'PATCH', { locked: true }, expect.anything());
    expect(within(live).getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });

  it('shows when a scheduled set opens and closes, and one with no section', async () => {
    items = [exam({ status: 'published', publishedAt: '2026-11-18T03:00:00Z', availability: 'upcoming', opensAt: '2026-11-28T00:00:00Z', closesAt: '2026-11-30T09:00:00Z', sectionId: null })];
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    expect(within(row).getByText('Scheduled')).toBeInTheDocument();
    expect(within(row).getByText('No section')).toBeInTheDocument();
    expect(row).toHaveTextContent(/Opens .* · Closes /);
  });

  it('deletes only after a second, plainer press', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    fireEvent.click(within(draft).getByRole('button', { name: 'Delete' }));
    expect(apiRequest).not.toHaveBeenCalledWith(expect.anything(), 'DELETE', null, expect.anything());
    fireEvent.click(within(draft).getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => expect(screen.queryByText('EE prelim')).toBeNull());
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x1', 'DELETE', null, expect.anything());
  });

  it('opens the builder, the sections and the pack import in the address, so Back leaves them', async () => {
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: /Sections/ }));
    expect(screen.getByText('sections screen')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=exams&sections=1');
  });

  it('opens the builder in the address', async () => {
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: /New exam/ }));
    expect(screen.getByText('builder null')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=exams&exam=new');
  });

  it('says how many took a set and opens its results', async () => {
    items = [exam({ status: 'published', publishedAt: '2026-11-18T03:00:00Z', takers: 4, average: 63 })];
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    expect(row).toHaveTextContent('4 learners took it · average 63% on the first try');
    fireEvent.click(within(row).getByRole('button', { name: 'Results' }));
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=exams&results=x1');
    expect(screen.getByText('results x1')).toBeInTheDocument();
  });

  it('opens the pack import in the address', async () => {
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: /Import pack/ }));
    expect(screen.getByText('pack import')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=exams&import=1');
  });

  it('admin rows name the topic and part', async () => {
    items = [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2024A', subject: 'Mathematics', topicId: 'alg' })];
    renderAt();
    const row = (await screen.findByText('Algebra · Test')).closest('li');
    expect(within(row).getByText('CG2024A')).toBeInTheDocument();
    expect(screen.queryByText('Test CG2024A')).toBeNull();
  });

  it('admin rows show the facts as chips', async () => {
    items = [exam({ id: 'a1', title: 'Algebra prelim', subject: 'Mathematics', topicId: 'alg', itemCount: 50, timeLimitSecs: 5400, status: 'published', publishedAt: '2026-11-18T03:00:00Z' })];
    renderAt();
    const row = (await screen.findByText('Algebra prelim')).closest('li');
    ['50 items', '1 h 30 min timed'].forEach((c) => expect(within(row).getByText(c)).toBeInTheDocument());
    expect(within(row).queryByText('Test or Evaluation')).toBeNull();
    expect(within(row).queryByText('Mathematics')).toBeNull();
  });

  it('a practice section shows an untimed chip, and no set is Mixed', async () => {
    items = [exam({ id: 'p1', title: 'Drill', sectionId: 'practice-problems' }), exam({ id: 'm1', title: 'Boards mix', subject: 'Mixed', topicId: null, sectionId: 'preboard', topics: [{ subject: 'ESAS', topic: 'Physics', count: 9 }, { subject: 'EE', topic: 'Electronics', count: 1 }] })];
    renderAt();
    // Saved as Mixed before 2026-12-17: most of its questions are ESAS.
    expect(within((await screen.findByText('Boards mix')).closest('li')).queryByText(/Mixed/)).toBeNull();
    expect(screen.getByRole('radio', { name: 'ESAS · 1' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Mixed/ })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'EE · 1' }));
    const drill = (await screen.findByText('Drill')).closest('li');
    expect(within(drill).getByText('untimed')).toBeInTheDocument();
    expect(drill).not.toHaveTextContent('starts untimed');
  });

  it('shares a set learners can start, with a link to its Start screen; not a draft or a locked one', async () => {
    const writeText = vi.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    const live = { status: 'published', publishedAt: '2026-12-17T03:00:00Z' };
    items = [exam({ ...live, id: 'w2', title: 'EE Weekly Exam 2 (EE) CG2024A', itemCount: 100, timeLimitSecs: 21600 }), exam({ ...live, id: 'lk', title: 'Locked one', locked: true }), exam({ id: 'dr', title: 'Draft one' })];
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Share EE Weekly Exam 2 (EE) CG2024A' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toMatch(/^EE Weekly Exam 2.* is ready on REE\.ai: 100 items, 6 h\.\nhttps:\/\/ree-tracker\.vercel\.app\/exams\?tab=assigned&start=w2$/);
    expect(screen.queryByRole('button', { name: 'Share Locked one' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Share Draft one' })).toBeNull();
  });

  it('takers sit beside the actions', async () => {
    items = [exam({ status: 'published', publishedAt: '2026-11-18T03:00:00Z', takers: 4, average: 63 })];
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    const takers = within(row).getByText('4 learners took it · average 63% on the first try');
    expect(takers.parentElement).toBe(within(row).getByRole('button', { name: 'Proofread' }).parentElement.parentElement);
  });

  it('publishes every draft of a card, and takes them all back', async () => {
    items = [
      exam({ id: 'a1', title: 'Algebra - Test', subject: 'Mathematics', topicId: 'alg' }),
      exam({ id: 'a2', title: 'Algebra - Practice', subject: 'Mathematics', topicId: 'alg', sectionId: 'practice-problems' }),
      exam({ id: 'a3', title: 'Algebra - Quiz', subject: 'Mathematics', topicId: 'alg', status: 'published', publishedAt: '2026-11-18T03:00:00Z' }),
    ];
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'More for Algebra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish 2 drafts' }));
    // One request, so learners hear once (the server announces the sets together).
    await waitFor(() => expect(patches()).toEqual([['/api/admin/assigned-exams', { ids: ['a1', 'a3', 'a2'].filter((id) => id !== 'a3'), status: 'published' }]]));
    expect(toast.success).toHaveBeenCalledWith('Published 2 sets for every learner.');
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish all 3' }));
    await waitFor(() => expect(patches()).toHaveLength(2));
  });

  it('folds a long subject to one line a card, finds a topic, and keeps it through Proofread', async () => {
    const tops = ['c1', 'psa', 'prot'];
    items = [
      ...tops.flatMap((t, i) => [
        exam({ id: `t${i}`, title: `Mod ${i} - Test (EE) CG2024A`, topicId: t }),
        exam({ id: `p${i}`, title: `Mod ${i} - Practice Problems (EE) CG2024A`, topicId: t, sectionId: 'practice-problems', status: 'published', publishedAt: '2026-11-18T03:00:00Z' }),
      ]),
      exam({ id: 'pre', title: 'EE Preboard 1', topicId: null, sectionId: 'preboard' }),
      exam({ id: 'm1', title: 'Transformer basics', subject: 'Mathematics', topicId: 'alg' }),
    ];
    renderAt('/admin?tab=exams&subject=EE');
    const card = (await screen.findByRole('button', { name: 'Power System Analysis' })).closest('section');
    expect(card).toHaveTextContent('Mod 1 · Test · Mod 1 · Practice Problems');
    expect(within(card).getByText('1 draft')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Proofread' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }));
    expect(screen.getAllByRole('button', { name: 'Proofread' })).toHaveLength(7);

    const picker = screen.getByRole('combobox', { name: 'Topic' });
    expect(within(picker).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'All topics · 4', 'Whole subject · 1 set', 'Electric Circuits 1 · 2 sets', 'Power System Analysis · 2 sets', 'Power System Protection · 2 sets',
    ]);
    fireEvent.change(picker, { target: { value: 'psa' } });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Power System Analysis']);
    fireEvent.click(screen.getAllByRole('button', { name: 'Proofread' })[0]);
    expect(await screen.findByText('proof t1')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('topic=psa');

    // Back from Proofread: the same topic.
    fireEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Power System Analysis' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('searches every subject by title, topic or section', async () => {
    items = [
      exam({ id: 'e1', title: 'Machinery 1 - Test', topicId: 'c1' }),
      exam({ id: 'm1', title: 'Transformer basics', subject: 'Mathematics', topicId: 'alg' }),
    ];
    renderAt('/admin?tab=exams&subject=EE');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search' }), { target: { value: 'transformer' } });
    expect(screen.getByText('1 set matches “transformer” in every subject.')).toBeInTheDocument();
    const card = screen.getByText('Transformer basics').closest('section');
    expect(within(card).getByText('Math')).toBeInTheDocument();
    expect(screen.queryByText('Machinery 1 · Test')).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value: 'circuits evaluation' } });
    expect(screen.getByText('Machinery 1 · Test')).toBeInTheDocument();
  });

  it('opens a saved set for editing', () => {
    renderAt('/admin?tab=exams&exam=x2');
    expect(screen.getByText('builder x2')).toBeInTheDocument();
  });

  it('opens a set’s proofread in the address', async () => {
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Proofread' }));
    expect(await screen.findByText('proof x1')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('proof=x1');
  });

  it('starts with a way in when there are none', async () => {
    items = [];
    renderAt();
    expect(await screen.findByText('No exams yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New exam/ })).toBeInTheDocument();
  });

  it('offers another try when the list won’t load', async () => {
    apiRequest.mockRejectedValueOnce(new Error('[OFFLINE]'));
    renderAt();
    expect(await screen.findByText(/You’re offline/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('EE prelim')).toBeInTheDocument();
  });
});
