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
vi.mock('./ProofreadSet', () => ({ default: ({ examId, onBack }) => <><p>proof {examId}</p><button type="button" onClick={onBack}>Back to the list</button></> }));

const exam = (over = {}) => ({
  id: 'x1', title: 'EE prelim', subject: 'EE', itemCount: 40, timeLimitSecs: 8640, status: 'draft',
  publishedAt: null, updatedAt: '2026-11-20T03:00:00Z', ...over,
});

function Where() {
  return <p data-testid="where">{useLocation().search}</p>;
}
const renderAt = (url = '/admin?tab=exams') => render(
  <MemoryRouter initialEntries={[url]}><AssignedExamsAdmin /><Where /></MemoryRouter>,
);

let items;
beforeEach(() => {
  vi.clearAllMocks();
  items = [exam(), exam({ id: 'x2', title: 'Mixed mock', subject: 'EE', status: 'published', publishedAt: '2026-11-18T03:00:00Z' })];
  apiRequest.mockImplementation(async (url, method, body) => {
    if (method === 'GET') return { items };
    if (method === 'PATCH') return body.ids ? { items: body.ids.map((id) => ({ id, status: body.status })) } : { item: body };
    return { success: true };
  });
});

describe('AssignedExamsAdmin', () => {
  it('lists drafts and published exams with their size, time and subject', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    expect(within(draft).getByText('Draft')).toBeInTheDocument();
    expect(draft).toHaveTextContent('EE · 40 items · 2 h 24 min');
    const live = screen.getByText('Mixed mock').closest('li');
    expect(within(live).getByText('Published')).toBeInTheDocument();
    expect(within(live).getByText('Exam')).toBeInTheDocument();
    // Unpublish waits under More; Results is on the row.
    expect(within(live).queryByRole('button', { name: 'Unpublish' })).toBeNull();
    expect(within(live).getByRole('button', { name: 'Results' })).toBeInTheDocument();
    fireEvent.click(within(live).getByRole('button', { name: 'More for Mixed mock' }));
    expect(within(live).getByRole('button', { name: 'Unpublish' })).toBeInTheDocument();
  });

  it('groups sets into module cards in syllabus order, under subject tabs', async () => {
    const t = (subject, topic, count, order) => ({ subject, topic, count, order });
    items = [
      exam({ id: 'm1', title: 'Trig test', subject: 'Mathematics', topics: [t('Mathematics', 'Trigonometry', 50, 2)] }),
      exam({ id: 'm2', title: 'Algebra test', subject: 'Mathematics', topics: [t('Mathematics', 'Algebra', 50, 1)] }),
      exam({ id: 'e1', title: 'Machines drill', subject: 'EE', topics: [t('EE', 'Machines', 10, 9)] }),
    ];
    renderAt();
    await screen.findByText('Trig test');
    expect(screen.queryByText('Machines drill')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Algebra', 'Trigonometry']);
    fireEvent.click(screen.getByRole('radio', { name: 'EE · 1' }));
    expect(screen.getByText('Machines drill')).toBeInTheDocument();
    expect(screen.queryByText('Trig test')).toBeNull();
  });

  it('moves an exam to another kind from More', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    fireEvent.change(within(draft).getByLabelText('Type'), { target: { value: 'practice-set' } });
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x1', 'PATCH', { kind: 'practice-set' }, expect.anything()));
    expect(toast.success).toHaveBeenCalledWith('Moved to Practice sets.');
    // The row's badge now says so, beside the Type option under More.
    await waitFor(() => expect(within(draft).getAllByText('Practice set')).toHaveLength(2));
  });

  it('publishes a draft for every learner', async () => {
    renderAt();
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(within(draft).getByText('Published')).toBeInTheDocument());
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x1', 'PATCH', { status: 'published' }, expect.anything());
    expect(toast.success).toHaveBeenCalledWith('Published for every learner.');
  });

  it('locks a published exam so learners see it but can’t start it, and unlocks it', async () => {
    renderAt();
    const live = (await screen.findByText('Mixed mock')).closest('li');
    const draft = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(draft).getByRole('button', { name: 'More for EE prelim' }));
    expect(within(draft).queryByRole('button', { name: 'Lock' })).toBeNull();
    fireEvent.click(within(live).getByRole('button', { name: 'More for Mixed mock' }));
    fireEvent.click(within(live).getByRole('button', { name: 'Lock' }));
    await waitFor(() => expect(within(live).getByText('Locked')).toBeInTheDocument());
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/x2', 'PATCH', { locked: true }, expect.anything());
    expect(within(live).getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });

  it('shows when a scheduled exam opens and closes', async () => {
    items = [exam({ status: 'published', publishedAt: '2026-11-18T03:00:00Z', availability: 'upcoming', opensAt: '2026-11-28T00:00:00Z', closesAt: '2026-11-30T09:00:00Z' })];
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    expect(within(row).getByText('Scheduled')).toBeInTheDocument();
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

  it('opens the builder in the address, so Back leaves it', async () => {
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: /New exam/ }));
    expect(screen.getByText('builder null')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('?tab=exams&exam=new');
  });

  it('says how many took an exam and opens its results', async () => {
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

  it('opens a set’s proofread in the address', async () => {
    renderAt();
    const row = (await screen.findByText('EE prelim')).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Proofread' }));
    expect(await screen.findByText('proof x1')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('proof=x1');
  });

  it('names a set by its short title inside its module card, with the full title beneath', async () => {
    items = [exam({ id: 'a1', title: 'Algebra - Test (MATH) CG2026A', subject: 'Mathematics', topics: [{ subject: 'Mathematics', topic: 'Algebra', count: 50, order: 1 }] })];
    renderAt();
    const row = (await screen.findByText('Test CG2026A')).closest('li');
    expect(row).toHaveTextContent('Algebra - Test (MATH) CG2026A');
  });

  it('publishes every draft of a module, and takes them all back', async () => {
    const alg = [{ subject: 'Mathematics', topic: 'Algebra', count: 50, order: 1 }];
    items = [
      exam({ id: 'a1', title: 'Algebra - Test', subject: 'Mathematics', topics: alg }),
      exam({ id: 'a2', title: 'Algebra - Practice', subject: 'Mathematics', topics: alg }),
      exam({ id: 'a3', title: 'Algebra - Quiz', subject: 'Mathematics', topics: alg, status: 'published', publishedAt: '2026-11-18T03:00:00Z' }),
    ];
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'More for Algebra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish 2 drafts' }));
    // One request, so learners hear once (the server announces the sets together).
    await waitFor(() => expect(apiRequest.mock.calls.filter((c) => c[1] === 'PATCH').map((c) => [c[0], c[2]])).toEqual([
      ['/api/admin/assigned-exams', { ids: ['a1', 'a2'], status: 'published' }],
    ]));
    expect(toast.success).toHaveBeenCalledWith('Published 2 sets for every learner.');
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish all 3' }));
    await waitFor(() => expect(apiRequest.mock.calls.filter((c) => c[1] === 'PATCH')).toHaveLength(2));
  });

  it('folds a long subject to one line a module, finds a topic, and keeps it through Proofread', async () => {
    const mods = ['Circuits 1', 'Circuits 2', 'Machinery 1', 'Machinery 2', 'Apparatus'];
    items = [
      ...mods.flatMap((m, i) => [
        exam({ id: `t${i}`, title: `${m} - Test (EE) CG2026A`, topics: [{ subject: 'EE', topic: m, count: 50, order: 20 + i }] }),
        exam({ id: `p${i}`, title: `${m} - Practice Problems (EE) CG2026A`, topics: [{ subject: 'EE', topic: m, count: 99, order: 20 + i }], status: 'published', publishedAt: '2026-11-18T03:00:00Z' }),
      ]),
      exam({ id: 'm1', title: 'Transformer basics', subject: 'Mathematics', topics: [{ subject: 'Mathematics', topic: 'Algebra', count: 9, order: 1 }] }),
    ];
    renderAt('/admin?tab=exams&subject=EE');
    const card = (await screen.findByRole('button', { name: 'Machinery 1' })).closest('section');
    expect(card).toHaveTextContent('Test CG2026A · Practice Problems CG2026A');
    expect(within(card).getByText('1 draft')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Proofread' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open all' }));
    expect(screen.getAllByRole('button', { name: 'Proofread' })).toHaveLength(10);

    fireEvent.change(screen.getByRole('combobox', { name: 'Topic' }), { target: { value: 'EE|Machinery 1' } });
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Machinery 1']);
    fireEvent.click(screen.getAllByRole('button', { name: 'Proofread' })[0]);
    expect(await screen.findByText('proof t2')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('topic=EE%7CMachinery+1');

    // Back from Proofread: the same topic.
    fireEvent.click(screen.getByRole('button', { name: 'Back to the list' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Machinery 1' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('searches every subject by title or topic', async () => {
    items = [
      exam({ id: 'e1', title: 'Machinery 1 - Test', topics: [{ subject: 'EE', topic: 'Machinery 1', count: 50, order: 22 }] }),
      exam({ id: 'm1', title: 'Transformer basics', subject: 'Mathematics', topics: [{ subject: 'Mathematics', topic: 'Algebra', count: 9, order: 1 }] }),
    ];
    renderAt('/admin?tab=exams&subject=EE');
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search' }), { target: { value: 'transformer' } });
    expect(screen.getByText('1 set matches “transformer” in every subject.')).toBeInTheDocument();
    const card = screen.getByText('Transformer basics').closest('section');
    expect(within(card).getByText('Math')).toBeInTheDocument();
    expect(screen.queryByText('Machinery 1 - Test')).toBeNull();
  });

  it('opens a saved exam for editing', () => {
    renderAt('/admin?tab=exams&exam=x2');
    expect(screen.getByText('builder x2')).toBeInTheDocument();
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
