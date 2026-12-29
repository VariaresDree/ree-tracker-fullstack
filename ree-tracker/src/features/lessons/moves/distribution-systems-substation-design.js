// The moving drawing of Library › Lessons › Distribution Systems and Substation Design (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { num } from '../figures/moving';

/** Of the most a bank could save on a load of Q kvar, the share a bank of q saves. */
export const savedShare = ({ q, Q }) => (2 * Q * q - q * q) / (Q * Q);
export const bankSize = {
  controls: [
    { id: 'q', label: 'Capacitor bank', min: 0, max: 3000, step: 100, start: 1500, unit: 'kvar' },
    { id: 'Q', label: 'Load’s reactive power', min: 1500, max: 3000, step: 100, start: 1500, unit: 'kvar' },
  ],
  at: ({ q, Q }) => ({
    series: [{ f: (x) => savedShare({ q: x, Q }), label: 'saving', area: true }],
    marks: [{ x: Q, label: 'Q_C = Q' }, { at: [q, savedShare({ q, Q })] }],
  }),
  read: ({ q, Q }) => [['Saved', `${num(100 * savedShare({ q, Q }), 0)}% of what’s possible`], ['Still on the line', q === Q ? 'nothing' : `${num(Math.abs(Q - q), 0)} kvar ${q < Q ? 'lagging' : 'leading'}`]],
  tasks: [
    { ask: 'Fit a bank half the size of the load’s kvar.', done: ({ q, Q }) => q === Q / 2, why: 'Half the bank already saves three quarters of the loss, since the loss goes as the square of what is left. The second half earns far less.' },
    { ask: 'Oversize it until the whole saving is gone.', done: ({ q, Q }) => q === 2 * Q, why: 'At twice the load’s kvar the line carries as much as before, only leading. This is what a fixed bank does to a feeder at night.' },
  ],
};
