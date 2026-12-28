import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// Admin › Question bank › Review: calculations no second model has checked are
// checked here, ten at a time, and what it found goes on each (2026-12-28).

const verifyQuestions = vi.fn();
const saveAnswerChecks = vi.fn();
vi.mock('../../services/geminiApi', () => ({ verifyQuestions: (...a) => verifyQuestions(...a) }));
vi.mock('../../services/dbQueries', () => ({ saveAnswerChecks: (...a) => saveAnswerChecks(...a) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));

const { default: AnswerCheckBar } = await import('./AnswerCheckBar');
const { needsAnswerCheck } = await import('../admin/ai/answerCheck');

const items = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, type: 'calculation', text: `Q${i}`, options: ['1', '2'], answer: '1' }));

beforeEach(() => { vi.clearAllMocks(); saveAnswerChecks.mockResolvedValue({ success: true }); });

it('only an unchecked calculation with no note yet needs a check', () => {
  const q = items(1)[0];
  expect(needsAnswerCheck(q)).toBe(true);
  expect(needsAnswerCheck({ ...q, type: 'conceptual' })).toBe(false);
  expect(needsAnswerCheck({ ...q, answerCheckedAt: '2026-12-28T00:00:00Z' })).toBe(false);
  expect(needsAnswerCheck({ ...q, reviewNote: 'Look at this' })).toBe(false);
  expect(needsAnswerCheck({ ...q, legacy: true })).toBe(false);
});

describe('the bar', () => {
  it('checks ten at a time, saves each batch, and passes on what was found', async () => {
    verifyQuestions.mockImplementation(async (qs) => qs.map((q) => ({ ...q, check: q.id === 'r1' ? { status: 'disagrees', choice: 'B', model: 'm' } : { status: 'agrees', model: 'm' } })));
    const onChecked = vi.fn();
    render(<AnswerCheckBar items={items(12)} onChecked={onChecked} />);
    await userEvent.click(screen.getByRole('button', { name: 'Double-check 12 answers' }));
    await waitFor(() => expect(onChecked).toHaveBeenCalledTimes(2));
    expect(verifyQuestions.mock.calls.map(([qs]) => qs.length)).toEqual([10, 2]);
    const sent = saveAnswerChecks.mock.calls[0][0];
    expect(sent[0]).toEqual({ id: 'r0', note: null });
    expect(sent[1]).toEqual({ id: 'r1', note: 'AI answer check (m) picked B; the key may be wrong.' });
    expect(onChecked.mock.calls[0][0]).toEqual(sent);
    expect(toast.success).toHaveBeenCalledWith('12 checked: 11 agree, 1 to look at.');
  });

  it('leaves out the ones the checker skipped, and stops at a failure with the rest still waiting', async () => {
    verifyQuestions
      .mockImplementationOnce(async (qs) => qs.map((q, i) => ({ ...q, check: { status: i ? 'agrees' : 'unchecked' } })))
      .mockRejectedValue(new Error('The AI is busy.'));
    const onChecked = vi.fn();
    render(<AnswerCheckBar items={items(12)} onChecked={onChecked} />);
    await userEvent.click(screen.getByRole('button', { name: 'Double-check 12 answers' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Stopped: The AI is busy. 9 checked; try the rest later.'));
    expect(saveAnswerChecks.mock.calls[0][0].map((x) => x.id)).not.toContain('r0');
    expect(onChecked).toHaveBeenCalledTimes(1);
  });

  it('is not there when nothing needs it', () => {
    const { container } = render(<AnswerCheckBar items={[]} onChecked={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
