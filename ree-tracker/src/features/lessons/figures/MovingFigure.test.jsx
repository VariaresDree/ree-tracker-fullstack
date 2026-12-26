// A drawing you can move: it opens on the lesson's numbers and words, changes with its
// sliders, ticks its questions, goes back, and stops moving by itself when asked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LessonFigure from './LessonFigure';

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('../../../motion/presets', () => ({ prefersReducedMotion: () => motion.reduced }));
afterEach(() => { motion.reduced = false; });

const figure = {
  type: 'circuit',
  alt: 'A 12 V source and a 4 ohm resistor.',
  parts: [['V', [0, 2], [0, 0], '12 V'], ['wire', [0, 0], [2, 0]], ['R', [2, 0], [2, 2], '4 Ω'], ['wire', [2, 2], [0, 2]]],
  move: {
    controls: [{ id: 'R', label: 'Resistance', min: 1, max: 12, step: 1, start: 4, unit: 'Ω' }],
    at: ({ R }, { parts }) => ({ parts: parts.map((p, i) => (i === 2 ? ['R', p[1], p[2], `${R} Ω`] : p)), flow: [[[[0, 2], [0, 0], [2, 0], [2, 2], [0, 2]], R === 12 ? 0 : 1 / R]] }),
    read: ({ R }) => [['Current', `${12 / R} A`]],
    tasks: [
      { ask: 'Get 6 A.', done: ({ R }) => R === 2, why: '12 V over 2 Ω.' },
      { ask: 'Get 1 A.', done: ({ R }) => R === 12, why: '12 V over 12 Ω.' },
    ],
  },
};
const slide = (value) => fireEvent.change(screen.getByRole('slider', { name: 'Resistance' }), { target: { value } });

describe('MovingFigure', () => {
  it('opens as the lesson wrote it, then says what it shows as it moves', () => {
    const { container } = render(<LessonFigure {...figure} />);
    expect(screen.getByRole('img', { name: 'A 12 V source and a 4 ohm resistor.' })).toBeInTheDocument();
    expect(container.querySelector('[data-moved]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();

    slide('6');
    const slider = screen.getByRole('slider', { name: 'Resistance' });
    expect(slider).toHaveAttribute('aria-valuetext', '6 Ω');
    expect(screen.getByRole('img', { name: 'Resistance 6 Ω. Current: 2 A' })).toHaveTextContent('6 Ω');
    expect(container.querySelector('[data-moved]')).not.toBeNull(); // the caption steps aside

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(slider).toHaveValue('4');
    expect(screen.getByRole('img', { name: 'A 12 V source and a 4 ohm resistor.' })).toBeInTheDocument();
  });

  it('ticks a question when it’s reached, keeps it, and moves on when told', () => {
    render(<LessonFigure {...figure} />);
    expect(screen.getByText('Get 6 A.')).toBeInTheDocument();
    slide('2');
    expect(screen.getByRole('status')).toHaveTextContent('Found it. 12 V over 2 Ω.');
    slide('3'); // reached stays reached
    expect(screen.getByRole('status')).toHaveTextContent('Found it.');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Get 1 A.')).toBeInTheDocument();
    expect(screen.queryByText(/Found it/)).not.toBeInTheDocument();
    slide('12');
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText(/You found all 2\./)).toBeInTheDocument();
  });

  it('runs the current, and stops it when asked', () => {
    const { container } = render(<LessonFigure {...figure} />);
    expect(container.querySelector('[data-flow] animate')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pause the current' }));
    expect(container.querySelector('[data-flow]')).not.toBeNull();
    expect(container.querySelector('[data-flow] animate')).toBeNull();
    slide('12'); // no current: nothing to run or pause
    expect(container.querySelector('[data-flow]')).toBeNull();
    expect(screen.queryByRole('button', { name: /the current/ })).not.toBeInTheDocument();
  });

  it('starts still for anyone who asks for less motion', () => {
    motion.reduced = true;
    const { container } = render(<LessonFigure {...figure} />);
    expect(container.querySelector('[data-flow] animate')).toBeNull();
    expect(screen.getByRole('button', { name: 'Play the current' })).toBeInTheDocument();
  });
});
