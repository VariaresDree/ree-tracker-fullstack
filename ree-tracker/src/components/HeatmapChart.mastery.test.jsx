// Mastery view: shared bands, effective (decayed) mastery, and a visible
// "fading" marker when time away has dropped a topic a band. BKT has no
// forgetting term, so a topic mastered in month one used to stay "Mastered"
// however long it went untouched.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('../store/useStore', () => ({
  useStore: (selector) => selector({ dynamicTOS: { Mathematics: ['Calculus', 'Algebra'] } }),
}));

const { default: HeatmapChart } = await import('./HeatmapChart');

const topic = (over) => ({ subject: 'Mathematics', attempts: 20, correct: 15, totalTime: 0, timedAttempts: 0, masteryN: 10, ...over });

describe('HeatmapChart — mastery', () => {
  it('bands on the effective value and marks a topic that has faded a band', () => {
    render(<HeatmapChart stats={{ microTopics: {
      Calculus: topic({ mastery: 0.9, masteryEffective: 0.6, daysSincePractice: 40 }),
    } }} />);
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('Developing · fading (40d)')).toBeInTheDocument();
    expect(screen.getByText('About 64% right lately, 6 points short of 70%')).toBeInTheDocument();
  });

  it('a recently practised topic shows its stored band with no marker', () => {
    render(<HeatmapChart stats={{ microTopics: {
      Algebra: topic({ mastery: 0.88, masteryEffective: 0.88, daysSincePractice: 0 }),
    } }} />);
    expect(screen.getByText('Mastered')).toBeInTheDocument();
    expect(screen.getByText('About 82% right lately')).toBeInTheDocument();
    expect(screen.queryByText(/fading/)).not.toBeInTheDocument();
  });
});

describe('HeatmapChart — drill from a tile', () => {
  it('a tile starts a targeted drill on its topic and subject', async () => {
    const { fireEvent } = await import('@testing-library/react');
    const onDrillTopic = vi.fn();
    render(<HeatmapChart onDrillTopic={onDrillTopic} stats={{ microTopics: {
      Calculus: topic({ mastery: 0.5, masteryEffective: 0.5, daysSincePractice: 2 }),
    } }} />);
    fireEvent.click(screen.getByRole('button', { name: /Drill Calculus/ }));
    expect(onDrillTopic).toHaveBeenCalledWith('Calculus', 'Mathematics');
  });
});

describe('HeatmapChart — subject picker', () => {
  // It was a role=tab row with no arrow keys and no panel for the tabs to name.
  it('is a named radio group that the arrow keys move through', async () => {
    const { fireEvent } = await import('@testing-library/react');
    render(<HeatmapChart stats={{ microTopics: {} }} />);
    const group = screen.getByRole('radiogroup', { name: 'Subject' });
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Math' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'ESAS' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'ESAS' }).className).toMatch(/pointer-coarse:min-h-11/);
  });
});

describe('HeatmapChart — speed against the board pace', () => {
  it('holds Mathematics to its own 180 s pace, not ESAS’s 144 s', async () => {
    const { fireEvent } = await import('@testing-library/react');
    render(<HeatmapChart stats={{ microTopics: {
      // 170 s per item: inside Mathematics' pace.
      Calculus: topic({ mastery: 0.7, masteryEffective: 0.7, totalTime: 1700, timedAttempts: 10 }),
    } }} />);
    fireEvent.click(screen.getByRole('button', { name: /Speed/ }));
    expect(screen.getByText(/Speed vs 180s limit/)).toBeInTheDocument();
    expect(screen.queryByText('Borderline')).not.toBeInTheDocument();
    expect(screen.queryByText('Critical risk')).not.toBeInTheDocument();
  });

  // 2026-11-13: honest mastery read as a verdict, with no target beside it.
  it('says what a mastery means in answers, and how far the 70% pass mark is', () => {
    render(<HeatmapChart stats={{ microTopics: {
      Calculus: topic({ mastery: 0.54, masteryEffective: 0.54, daysSincePractice: 0 }),
    } }} />);
    expect(screen.getByText('About 60% right lately, 10 points short of 70%')).toBeInTheDocument();
    expect(screen.getByText(/The board’s pass mark is 70% right/)).toBeInTheDocument();
    expect(screen.getByText('Mastery by topic')).toBeInTheDocument();
  });
});
