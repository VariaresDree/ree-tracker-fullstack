// src/features/assigned-exams/admin/PackImport.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { apiRequest } from '../../../services/dbQueries';
import PackImport from './PackImport';
import { importLabel } from '../examMath';

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));

const pack = { format: 'ree-module-pack/1', subject: 'Mathematics', topic: 'Algebra', publish: true, questions: [], sets: [] };
const preview = {
  subject: 'Mathematics', topic: 'Algebra', publish: true,
  questions: { total: 348, new: 340, reused: 3, repeats: 5 },
  sets: [{ title: 'Algebra - Test', kind: 'exam', items: 50, minutes: 90 }, { title: 'Algebra - Practice Problems', kind: 'practice-set', items: 294, minutes: 588 }],
};
const paste = (text) => {
  fireEvent.change(screen.getByLabelText(/Or paste the pack/), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check pasted pack' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockImplementation(async (url, method, body) => (body.dryRun
    ? { ok: true, problems: [], warnings: [], preview }
    : { ok: true, problems: [], warnings: [], preview, created: 340, sets: [{ id: 'x1', title: 'Algebra - Test', items: 50, status: body.publish ? 'published' : 'draft' }] }));
});

describe('PackImport', () => {
  it('previews a pasted pack, then imports it and says what went in', async () => {
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify(pack));
    expect(await screen.findByRole('heading', { name: 'Math · Algebra' })).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledWith('/api/admin/assigned-exams/import-pack', 'POST', { ...pack, dryRun: true }, expect.anything());
    expect(screen.getByText(/348 questions: 340 new, 3 already in the bank \(reused, not copied\), 5 repeating another/)).toBeInTheDocument();
    expect(screen.getByText('Algebra - Practice Problems')).toBeInTheDocument();
    expect(screen.getByText('294 items · 9 h 48 min')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Import 340 questions and 2 sets' }));
    expect(await screen.findByText('Imported 340 new questions.')).toBeInTheDocument();
    expect(apiRequest.mock.calls[1][2]).toMatchObject({ publish: false, dryRun: false });
    expect(screen.getByText('Algebra - Test: 50 items, saved as a draft')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Imported as drafts.');
  });

  it('says explanations were replaced, not "drafts", for a pack with no sets', async () => {
    const only = { ...preview, questions: { total: 340, new: 0, reused: 340, repeats: 0, updated: 335 }, sets: [] };
    apiRequest.mockImplementation(async (url, method, body) => (body.dryRun
      ? { ok: true, problems: [], warnings: [], preview: only }
      : { ok: true, problems: [], warnings: [], preview: only, created: 0, updated: 335, sets: [] }));
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify({ ...pack, updateExplanations: true }));
    expect(await screen.findByText(/335 of those get the pack's explanation/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Replace 335 explanations' }));
    expect(await screen.findByText(/Replaced 335 explanations/)).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Explanations replaced.');
  });

  it('lists the problems and offers no import while there are any', async () => {
    apiRequest.mockResolvedValue({ ok: false, problems: ['Item 1: the answer "E" is none of its choices.'], warnings: [], preview });
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify(pack));
    expect(await screen.findByText('Item 1: the answer "E" is none of its choices.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Import/ })).toBeNull();
  });

  it('reads a pack from its link', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, text: async () => JSON.stringify(pack) });
    render(<PackImport onDone={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Pack link/), { target: { value: 'https://gist.githubusercontent.com/u/abc/raw/pack.json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check link' }));
    expect(await screen.findByRole('heading', { name: 'Math · Algebra' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('https://gist.githubusercontent.com/u/abc/raw/pack.json');
    fetchMock.mockRestore();
  });

  it('says plainly when the text isn’t a pack, without asking the server', async () => {
    render(<PackImport onDone={vi.fn()} />);
    paste('{ not json');
    expect(await screen.findByRole('alert')).toHaveTextContent('isn’t valid JSON');
    paste(JSON.stringify({ hello: 1 }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('isn’t a module pack'));
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('names what a pack writes: new questions, replaced explanations and sets', () => {
    const p = (q, sets = 0) => ({ questions: { new: 0, updated: 0, ...q }, sets: Array(sets).fill({}) });
    expect(importLabel(p({ new: 340 }, 2))).toBe('Import 340 questions and 2 sets');
    expect(importLabel(p({ updated: 348 }))).toBe('Replace 348 explanations');
    expect(importLabel(p({ new: 4, updated: 6 }, 1))).toBe('Import 4 questions, 6 explanations and 1 set');
    expect(importLabel(p({}))).toBe('Import 0 questions');
  });
});
