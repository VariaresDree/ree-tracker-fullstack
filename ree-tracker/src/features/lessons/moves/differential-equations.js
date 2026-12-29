// The moving drawing of Library › Lessons › Differential Equations (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** Per minute, for a body that goes from 90 °C to T5 in 5 minutes in a room at Ts. */
export const coolingRate = ({ T5, Ts }) => Math.log((90 - Ts) / (T5 - Ts)) / 5;
export const minutesTo40 = (v) => (v.Ts < 40 ? Math.log((90 - v.Ts) / (40 - v.Ts)) / coolingRate(v) : Infinity);
export const cooling = {
  controls: [
    { id: 'T5', label: 'Reading after 5 minutes', min: 50, max: 85, step: 1, start: 70, unit: '°C' },
    { id: 'Ts', label: 'Room', min: 0, max: 40, step: 5, start: 25, unit: '°C' },
  ],
  at: (v) => ({
    series: [{ f: (t) => v.Ts + (90 - v.Ts) * Math.exp(-coolingRate(v) * t), colour: colourOf(0) }],
    marks: [{ y: v.Ts }, { at: [5, v.T5], label: `${v.T5} °C at 5 min` }],
  }),
  read: (v) => [['Rate k', `${num(coolingRate(v), 4)} a minute`], ['Reaches 40 °C', v.Ts < 40 ? `after ${num(minutesTo40(v))} min` : 'never']],
  tasks: [
    { ask: 'Get it down to 40 °C within 10 minutes.', done: (v) => minutesTo40(v) <= 10, why: 'A lower reading at 5 minutes means a larger k, and one known reading fixes the whole curve. That is how the time of death is worked out.' },
    { ask: 'Set the room so that it never gets to 40 °C.', done: ({ Ts }) => Ts === 40, why: 'It only closes in on the room’s temperature, ever more slowly as the gap shrinks, and never gets there.' },
  ],
};
