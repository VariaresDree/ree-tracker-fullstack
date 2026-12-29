// The moving drawing of Library › Lessons › Fundamentals of Electronic Communications (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** Per cent of the total power that is in the sidebands. */
export const sidebandShare = (m) => (100 * m * m) / (2 + m * m);
export const amWave = {
  controls: [{ id: 'm', label: 'Modulation index m', min: 0, max: 1.5, step: 0.1, start: 0.8 }],
  at: ({ m }) => {
    const envelope = (t) => 1 + m * Math.cos(2 * Math.PI * t);
    return {
      y: m > 1 ? [-2.6, 2.6] : [-2, 2],
      series: [
        { f: (t) => envelope(t) * Math.cos(20 * Math.PI * t) },
        { f: envelope, dashed: true, colour: colourOf(1) },
        { f: (t) => -envelope(t), dashed: true, colour: colourOf(1) },
      ],
    };
  },
  read: ({ m }) => [['Envelope', `${num(1 - m)} to ${num(1 + m)}`], ['Total power', `${num(1 + (m * m) / 2)} × carrier`], ['In the sidebands', `${num(sidebandShare(m), 1)}%`]],
  tasks: [
    { ask: 'Modulate it to exactly 100%.', done: ({ m }) => m === 1, why: 'The envelope just touches zero. Even here only a third of the power carries the message: two thirds is carrier.' },
    { ask: 'Overmodulate it.', done: ({ m }) => m > 1, why: 'The envelope crosses zero and turns over, so an envelope detector gives back a distorted message, and the extra sidebands spill into the next channel.' },
  ],
};
