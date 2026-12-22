import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SubjectPace from './SubjectPace';

const timed = (subject, secs, correct = 6) => ({ subject, totalTime: secs * 20_000, timedAttempts: 20, attempts: 20, correct });
const show = (...topics) => render(<MemoryRouter><SubjectPace microTopics={Object.fromEntries(topics.map((t, i) => [`T${i}`, t]))} /></MemoryRouter>);

describe('SubjectPace', () => {
  it('names the subject furthest over the board’s time', () => {
    show(timed('ESAS', 160), timed('EE', 250));
    expect(screen.getByText('EE takes 34 seconds a question more than the board allows.')).toBeInTheDocument();
  });

  it('says so when every subject is inside it', () => {
    show(timed('Mathematics', 65), timed('EE', 200));
    expect(screen.getByText(/within the board’s time in every subject here/)).toBeInTheDocument();
  });

  // 10 seconds an EE item was praised as "within the board's time".
  it('doesn’t praise answers given in seconds', () => {
    show(timed('Mathematics', 65), timed('ESAS', 11), timed('EE', 10));
    expect(screen.getByText('Your ESAS and EE answers took under 15 seconds each, which looks like guessing. The board gives you far longer.')).toBeInTheDocument();
  });

  it('quick and mostly right is not guessing', () => {
    show(timed('EE', 11, 18));
    expect(screen.getByText(/within the board’s time in every subject here/)).toBeInTheDocument();
  });

  it('reads properly for three subjects, and for one second', () => {
    show(timed('Mathematics', 9), timed('ESAS', 11), timed('EE', 10));
    expect(screen.getByText(/^Your Math, ESAS and EE answers/)).toBeInTheDocument();
    show(timed('ESAS', 145));
    expect(screen.getByText('ESAS takes 1 second a question more than the board allows.')).toBeInTheDocument();
  });

  it('waits for enough timed answers', () => {
    show({ subject: 'EE', totalTime: 9000, timedAttempts: 1 });
    expect(screen.getByText(/Answer a few more questions/)).toBeInTheDocument();
  });
});
