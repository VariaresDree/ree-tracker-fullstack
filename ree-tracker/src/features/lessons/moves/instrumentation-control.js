// The moving drawing of Library › Lessons › Instrumentation and Control (2026-12-29): what each one's
// sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting.
import { colourOf } from '../figures/figureMath';
import { num } from '../figures/moving';

/** The signed frequency (Hz) that samples at fs make a signal at f look like. */
export const aliasOf = ({ f, fs }) => f - fs * Math.round(f / fs);
export const sampling = {
  controls: [
    { id: 'f', label: 'Signal', min: 50, max: 1000, step: 50, start: 900, unit: 'Hz' },
    { id: 'fs', label: 'Samples a second', min: 1000, max: 3000, step: 250, start: 1000 },
  ],
  at: ({ f, fs }) => {
    const wave = (t) => Math.sin((2 * Math.PI * f * t) / 1000);
    const seen = aliasOf({ f, fs });
    return {
      series: [
        { f: wave },
        { f: (t) => Math.sin((2 * Math.PI * seen * t) / 1000), dashed: true, colour: colourOf(1) },
        { points: Array.from({ length: Math.floor(fs / 100) + 1 }, (_, k) => [(1000 * k) / fs, wave((1000 * k) / fs)]), dots: true, colour: colourOf(2) },
      ],
    };
  },
  read: ({ f, fs }) => [['The samples look like', `${num(Math.abs(aliasOf({ f, fs })), 0)} Hz`], ['It needs more than', `${2 * f} a second`], ['So it is', fs > 2 * f ? 'read true' : 'misread']],
  tasks: [
    { ask: 'Sample the 900 Hz signal fast enough to read it true.', done: ({ f, fs }) => f === 900 && fs > 1800, why: 'More than two samples a cycle: above 1800 a second. No filter can undo aliasing afterwards, because the samples themselves are the same.' },
    { ask: 'At 1000 samples a second, find the fastest signal still read true.', done: ({ f, fs }) => fs === 1000 && f === 450, why: 'Anything below half the sampling rate, 500 Hz. At exactly half, every sample could land on a zero crossing.' },
  ],
};
