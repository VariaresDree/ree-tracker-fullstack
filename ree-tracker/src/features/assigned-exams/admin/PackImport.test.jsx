// src/features/assigned-exams/admin/PackImport.test.jsx
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { apiRequest } from '../../../services/dbQueries';
import PackImport from './PackImport';
import { groupProblems, groupWarnings, importLabel, keyOf, packItems } from '../examMath';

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
  fireEvent.click(screen.getByRole('radio', { name: 'Paste' }));
  fireEvent.change(screen.getByLabelText(/Paste the pack/), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check pasted pack' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  apiRequest.mockImplementation(async (url, method, body) => (body.dryRun
    ? { ok: true, problems: [], warnings: [], preview }
    : { ok: true, problems: [], warnings: [], preview, created: 340, sets: [{ id: 'x1', title: 'Algebra - Test', items: 50, status: body.publish ? 'published' : 'draft' }] }));
});

describe('groupWarnings and packItems', () => {
  it('says a repeated note once for all its items, and what was left out first', () => {
    const older = "an older bank question has this text with different choices, so the pack's version is added as a new question.";
    expect(groupWarnings([`Item 1: ${older}`, `Item 38: ${older}`, '"ESAS 3 (ESAS)": item 48 repeats an earlier item, so it\'s left out once.', 'Something else.'])).toEqual([
      'Item 48: left out, because the set already has the same question with the same choices.', `Items 1, 38: ${older}`, 'Something else.',
    ]);
    expect(groupWarnings(undefined)).toEqual([]);
  });

  it('shows how many of the pack’s items a set keeps', () => {
    expect(packItems({ items: 145, listed: 149 })).toBe('145 of 149 items');
    expect(packItems({ items: 100 })).toBe('100 items');
  });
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

  it('marks a set the pack replaces, and says its items were replaced', async () => {
    const tc = { ...preview, questions: { total: 50, new: 4, reused: 46, repeats: 0, updated: 0, tagged: 30 }, sets: [{ title: 'Algebra - Topic Check (MATH)', kind: 'exam', items: 50, minutes: 150, replaces: true }] };
    apiRequest.mockImplementation(async (url, method, body) => (body.dryRun
      ? { ok: true, problems: [], warnings: [], preview: tc }
      : { ok: true, problems: [], warnings: [], preview: tc, created: 4, tagged: 30, sets: [{ id: 'tc1', title: 'Algebra - Topic Check (MATH)', items: 50, status: 'published', replaced: true }] }));
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify(pack));
    expect(await screen.findByText("Replaces the set's items")).toBeInTheDocument();
    expect(screen.getByText(/30 bank questions get their subtopic/)).toBeInTheDocument();
    // Its status is its own: no publish choice for a pack that only replaces.
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Import 4 questions and 1 set' }));
    expect(await screen.findByText('Algebra - Topic Check (MATH): 50 items, its items replaced')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Imported.');
  });

  it('lists the problems and offers no import while there are any', async () => {
    apiRequest.mockResolvedValue({ ok: false, problems: ['Item 1: the answer "E" is none of its choices.'], warnings: [], preview });
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify(pack));
    expect(await screen.findByRole('list', { name: 'Problems' })).toHaveTextContent('Item 1the answer "E" is none of its choices.');
    expect(screen.queryByRole('button', { name: /^Import/ })).toBeNull();
  });

  it('reads a pack from its link', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, text: async () => JSON.stringify(pack) });
    render(<PackImport onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Link' }));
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

  it('opens on a pack file and shows one source at a time', () => {
    render(<PackImport onDone={vi.fn()} />);
    expect(screen.getByRole('radio', { name: 'File' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Pick pack files')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Pack link/)).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Link' }));
    expect(screen.getByLabelText(/Pack link/)).toBeInTheDocument();
    expect(screen.queryByText('Pick pack files')).toBeNull();
  });

  it('groups the problems by item, the pack-wide ones first', async () => {
    apiRequest.mockResolvedValue({ ok: false, warnings: [], preview, problems: [
      'Item 12: the answer "E" is none of its choices.', 'A set named "Algebra - Test" already exists.', 'Item 12: two choices read the same.',
    ] });
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify(pack));
    const list = await screen.findByRole('list', { name: 'Problems' });
    expect(list).toHaveTextContent(/^A set named "Algebra - Test" already exists\.Item 12the answer "E" is none of its choices\.two choices read the same\.$/);
  });

  it('shows every item with its key, and filters to the items with problems', async () => {
    const items = [
      { ref: 1, text: 'One plus one?', options: ['1', '2'], answer: 'B', explanation: '**Key idea:** Add.\n\n**Solution:** 2.\n\n**Answer:** 2' },
      { ref: 2, text: 'Two plus two?', options: ['4', '5'], answer: '6', explanation: 'none' },
    ];
    apiRequest.mockResolvedValue({ ok: false, warnings: [], preview, problems: ['Item 2: the answer "6" is none of its choices.'] });
    render(<PackImport onDone={vi.fn()} />);
    paste(JSON.stringify({ ...pack, questions: items }));
    const list = await screen.findByRole('list', { name: 'Items in the pack' });
    expect(list.querySelectorAll(':scope > li')).toHaveLength(2);
    expect(screen.getByText('One plus one?').closest('li')).toHaveTextContent('Key');
    fireEvent.click(screen.getByRole('radio', { name: 'With problems · 1' }));
    expect(screen.getByRole('list', { name: 'Items in the pack' }).querySelectorAll(':scope > li')).toHaveLength(1);
    expect(screen.queryByText('One plus one?')).toBeNull();
  });

  it('links each imported set to its proofread', async () => {
    const onProof = vi.fn();
    render(<PackImport onDone={vi.fn()} onProof={onProof} />);
    paste(JSON.stringify(pack));
    fireEvent.click(await screen.findByRole('button', { name: /^Import/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Proofread Algebra - Test' }));
    expect(onProof).toHaveBeenCalledWith('x1');
  });

  it('groupProblems and keyOf', () => {
    expect(groupProblems(['Item 3: a.', 'Pack-wide.', 'Item 10 appears twice in the pack.', 'Item 3: b.'])).toEqual([
      { ref: null, lines: ['Pack-wide.'] },
      { ref: '3', lines: ['a.', 'b.'] },
      { ref: '10', lines: ['appears twice in the pack.'] },
    ]);
    expect(keyOf({ answer: 'C', options: ['1', '2', '3'] })).toBe('3');
    expect(keyOf({ answer: '$2$', options: ['1', '2'] })).toBe('2');
    expect(keyOf({ answer: 'G', options: ['1', '2'] })).toBeNull();
  });

  it('names what a pack writes: new questions, replaced explanations and sets', () => {
    const p = (q, sets = 0) => ({ questions: { new: 0, updated: 0, ...q }, sets: Array(sets).fill({}) });
    expect(importLabel(p({ new: 340 }, 2))).toBe('Import 340 questions and 2 sets');
    expect(importLabel(p({ updated: 348 }))).toBe('Replace 348 explanations');
    expect(importLabel(p({ new: 4, updated: 6 }, 1))).toBe('Import 4 questions, 6 explanations and 1 set');
    expect(importLabel(p({}))).toBe('Import 0 questions');
  });
});
