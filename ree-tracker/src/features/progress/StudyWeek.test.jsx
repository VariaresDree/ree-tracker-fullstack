// Progress › Habits, first: the last seven days, and the next thing to do.
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StudyWeek from './StudyWeek';

const show = (calendar, streak = 0, target = 50) => render(
  <MemoryRouter><StudyWeek activityCalendar={calendar} streak={streak} target={target} today="2026-12-23" /></MemoryRouter>,
);

describe('StudyWeek', () => {
  it('after a gap, says when you last studied and offers a small set', () => {
    show({ '2026-12-02': 50, '2026-12-01': 12 });
    expect(screen.getByRole('heading', { level: 2, name: 'No study in the last 7 days' })).toBeInTheDocument();
    expect(screen.getByText('Your last day was Wed, Dec 2. Ten questions is enough to start again.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Answer 10 questions' })).toHaveAttribute('href', '/practice');
    expect(screen.getByText('Best streak').parentElement).toHaveTextContent('2 days');
  });

  it('counts the days and says how the week compares', () => {
    show({ '2026-12-22': 60, '2026-12-20': 20, '2026-12-10': 5, '2026-12-14': 30 }, 1);
    expect(screen.getByRole('heading', { level: 2, name: 'You studied on 2 of the last 7 days' })).toBeInTheDocument();
    expect(screen.getByText('80 questions, 45 more than the 7 days before. Nothing yet today.')).toBeInTheDocument();
    const days = within(screen.getByRole('list', { name: 'Questions answered, last 7 days' })).getAllByRole('listitem');
    expect(days).toHaveLength(7);
    expect(days[5]).toHaveTextContent('Tue, Dec 22: 60 questions');
    expect(days[6]).toHaveTextContent('Today: no questions');
  });

  // The stored streak can know of days the calendar on this device doesn't.
  it('the best streak is never below the one now', () => {
    show({ '2026-12-23': 5 }, 4);
    expect(screen.getByText('Best streak').parentElement).toHaveTextContent('4 days');
  });

  it('leaves the date out when the only day studied is after today (a device clock that ran ahead)', () => {
    show({ '2026-12-25': 5 });
    expect(screen.getByText('Ten questions is enough to start again.')).toBeInTheDocument();
  });

  it('with today’s target met, asks for nothing more', () => {
    show({ '2026-12-23': 50 }, 1);
    expect(screen.getByText(/Today’s target is done\./)).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
