// src/features/assigned-exams/admin/SectionsManager.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { apiRequest } from '../../../services/dbQueries';
import SectionsManager from './SectionsManager';

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));

const BASE = '/api/admin/exam-sections';
let sections;
beforeEach(() => {
  vi.clearAllMocks();
  sections = [
    { id: 'preboard', name: 'Preboard', mode: 'timed', sets: 3 },
    { id: 'practice-problems', name: 'Practice Problems', mode: 'practice', sets: 40 },
    { id: 'drills', name: 'Drills', mode: 'timed', sets: 0 },
  ];
  apiRequest.mockImplementation(async (url, method, body) => {
    if (method === 'GET') return { items: sections };
    if (method === 'POST') return { item: { id: 'mock-board', ...body } };
    if (method === 'PATCH') return { item: { ...sections.find((s) => url.endsWith(s.id)), ...body } };
    if (method === 'PUT') return { items: body.ids.map((id) => sections.find((s) => s.id === id)) };
    if (method === 'DELETE') {
      sections = sections.filter((s) => !url.includes(`/${s.id}`));
      return { success: true };
    }
    return null;
  });
});

const rowOf = (name) => screen.getByText(name, { selector: 'p' }).closest('li');
const names = () => within(screen.getByRole('list', { name: 'Sections in order' })).getAllByRole('listitem').map((li) => li.querySelector('p').textContent);

describe('Admin › Assigned exams › Sections', () => {
  it('lists the sections in order, with their set counts and how their sets start', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Preboard', { selector: 'p' });
    expect(names()).toEqual(['Preboard', 'Practice Problems', 'Drills']);
    expect(rowOf('Preboard')).toHaveTextContent('3 sets');
    expect(within(rowOf('Practice Problems')).getByRole('combobox', { name: 'Sets start' })).toHaveValue('practice');
    // The first can't go up, the last can't go down.
    expect(screen.getByRole('button', { name: 'Move up: Preboard' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move down: Drills' })).toBeDisabled();
  });

  it('adds a section, and says where sets get moved into it', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Preboard', { selector: 'p' });
    expect(screen.getByRole('button', { name: /Add section/ })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'New section' }), { target: { value: '  Mock Board ' } });
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Sets start' }).at(-1), { target: { value: 'practice' } });
    fireEvent.click(screen.getByRole('button', { name: /Add section/ }));
    await waitFor(() => expect(names()).toEqual(['Preboard', 'Practice Problems', 'Drills', 'Mock Board']));
    expect(apiRequest).toHaveBeenCalledWith(BASE, 'POST', { name: 'Mock Board', mode: 'practice' }, expect.anything());
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Move sets into it'));
    expect(screen.getByRole('textbox', { name: 'New section' })).toHaveValue('');
  });

  it('renames a section and changes how its sets start', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Drills', { selector: 'p' });
    fireEvent.click(screen.getByRole('button', { name: 'Rename Drills' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Weekly Drills' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Weekly Drills', { selector: 'p' })).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith(`${BASE}/drills`, 'PATCH', { name: 'Weekly Drills' }, expect.anything());

    fireEvent.change(within(rowOf('Preboard')).getByRole('combobox', { name: 'Sets start' }), { target: { value: 'practice' } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Preboard sets now start as untimed practice.'));
    expect(apiRequest).toHaveBeenCalledWith(`${BASE}/preboard`, 'PATCH', { mode: 'practice' }, expect.anything());
  });

  it('moves a section up or down, and saves the whole order', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Drills', { selector: 'p' });
    fireEvent.click(screen.getByRole('button', { name: 'Move up: Drills' }));
    await waitFor(() => expect(names()).toEqual(['Preboard', 'Drills', 'Practice Problems']));
    expect(apiRequest).toHaveBeenCalledWith(`${BASE}/order`, 'PUT', { ids: ['preboard', 'drills', 'practice-problems'] }, expect.anything());
  });

  it('deletes an empty section at once, and moves a full one’s sets first', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Drills', { selector: 'p' });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Drills' }));
    expect(rowOf('Drills')).toHaveTextContent('It holds no sets.');
    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => expect(names()).toEqual(['Preboard', 'Practice Problems']));
    expect(apiRequest).toHaveBeenCalledWith(`${BASE}/drills`, 'DELETE', null, expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Delete Preboard' }));
    const moveTo = within(rowOf('Preboard')).getByRole('combobox', { name: 'Move its 3 sets to' });
    expect([...moveTo.options].map((o) => o.textContent)).toEqual(['Practice Problems']);
    fireEvent.click(screen.getByRole('button', { name: 'Move and delete' }));
    await waitFor(() => expect(names()).toEqual(['Practice Problems']));
    expect(apiRequest).toHaveBeenCalledWith(`${BASE}/preboard?moveTo=practice-problems`, 'DELETE', null, expect.anything());
    expect(toast.success).toHaveBeenCalledWith('Deleted. Its sets moved to Practice Problems.');
  });

  it('says why a change was refused, and re-reads the list', async () => {
    render(<SectionsManager onBack={() => {}} />);
    await screen.findByText('Drills', { selector: 'p' });
    apiRequest.mockImplementationOnce(async () => { throw new Error('A section named Preboard already exists.'); });
    fireEvent.click(screen.getByRole('button', { name: 'Rename Drills' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Preboard' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('already exists')));
    // Still renaming, so the name can be fixed.
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Preboard');
    expect(apiRequest.mock.calls.filter((c) => c[1] === 'GET')).toHaveLength(2);
  });

  it('goes back to the list', async () => {
    const onBack = vi.fn();
    render(<SectionsManager onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: /Assigned exams/ }));
    expect(onBack).toHaveBeenCalled();
  });
});
