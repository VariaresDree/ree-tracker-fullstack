import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';

// The class note: what it says from the week's figures, and posting it as you left it.

const listNights = vi.fn();
vi.mock('../../battle-nights/nightsApi', () => ({ listNights: () => listNights() }));
vi.mock('../../../services/dbQueries', () => ({ apiRequest: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-hot-toast', () => ({ default: toast }));
const { classNote } = await import('./noteText');
const { default: ClassNote } = await import('./ClassNote');

const APP = 'https://ree-tracker.vercel.app';
const NIGHT = { id: 'N1', phase: 'upcoming', startsAt: '2027-01-03T13:00:00Z', weekly: true, timeLimitSecs: 1800, config: { mode: 'subject', subject: 'Mathematics', count: 20 } };
const WEEK = { learners: 8, answers: 564, right: 429, subjects: { Mathematics: 511, ESAS: 44, EE: 9 }, before: { learners: 5, answers: 195 } };
const TODAY = '2026-12-29';

describe('what the note says', () => {
  it('thanks the class, names the subject left behind, and says what is next', () => {
    expect(classNote({ week: WEEK, night: NIGHT, today: TODAY })).toBe([
      'REE.ai class note',
      '8 of you answered 564 questions in the last 7 days, 76% right. That’s up from 195 the week before.',
      '',
      `EE is 45% of the board and 2% of those answers. A short mock covers all three subjects, 30 questions in about 1 h 33 min:`,
      `${APP}/exams`,
      '',
      'Today’s five, the same questions for everyone:',
      `${APP}/daily-five`,
      '',
      'Battle night, Sunday, 3 January, 9:00 PM',
      'Mathematics · 20 questions · 30 min',
      `${APP}/battle-night/N1`,
      '',
      '118 days to the board, Apr 26–27, 2027.',
    ].join('\n'));
  });

  it('says nothing of a week that went down, or of how many took no part', () => {
    const text = classNote({ week: { ...WEEK, before: { learners: 15, answers: 3193 } }, today: TODAY });
    expect(text).not.toMatch(/3,193|before|36/);
    expect(text).not.toMatch(/Battle night/); // none is set
    expect(classNote({ week: { ...WEEK, right: 300 }, today: TODAY })).toMatch(/in the last 7 days\. That’s up/); // 53% right is left out
  });

  it('has no complaint when the subjects are fair, or too few answers to tell', () => {
    expect(classNote({ week: { ...WEEK, subjects: { Mathematics: 160, ESAS: 170, EE: 234 } }, today: TODAY })).toMatch(/All three subjects got a fair share\./);
    const few = classNote({ week: { learners: 1, answers: 1, right: 1, subjects: { Mathematics: 1, ESAS: 0, EE: 0 }, before: { answers: 0 } }, today: TODAY });
    expect(few).toMatch(/^REE.ai class note\n1 of you answered 1 question in the last 7 days, 100% right\.\n\nToday’s five/);
  });

  it('after a week with no answers, or from an older server, it just invites', () => {
    for (const week of [undefined, { ...WEEK, learners: 0, answers: 0, right: 0 }]) {
      const text = classNote({ week, today: TODAY });
      expect(text).toMatch(/A new week to start on\. Five questions is enough for today\./);
      expect(text).not.toMatch(/NaN|undefined|0 of you/);
    }
  });

  it('goes without a board date once none is listed', () => {
    expect(classNote({ week: WEEK, today: '2028-01-01' })).not.toMatch(/to the board/);
  });
});

describe('writing it', () => {
  const writeText = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    writeText.mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    listNights.mockResolvedValue({ items: [NIGHT], serverNow: Date.parse('2026-12-29T04:00:00Z') });
  });

  it('is copied as you left it, then closes', async () => {
    const onClose = vi.fn();
    const { baseElement } = render(<ClassNote week={WEEK} onClose={onClose} />);
    const box = await screen.findByRole('textbox', { name: 'Message' });
    expect(box.value).toMatch(/battle-night\/N1/);
    expect((await axe(baseElement, { rules: { region: { enabled: false } } })).violations).toEqual([]);
    fireEvent.change(box, { target: { value: `${box.value}\nSee you Sunday!` } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toMatch(/See you Sunday!$/);
    expect(toast.success).toHaveBeenCalled();
  });

  it('is written without the battle night when that can’t be read, and stays open when copying fails', async () => {
    listNights.mockRejectedValue(new Error('down'));
    writeText.mockRejectedValue(new Error('blocked'));
    const onClose = vi.fn();
    render(<ClassNote week={WEEK} onClose={onClose} />);
    expect((await screen.findByRole('textbox', { name: 'Message' })).value).toMatch(/Today’s five/);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), { target: { value: '  ' } });
    expect(screen.getByRole('button', { name: 'Copy' })).toBeDisabled();
  });
});
