// src/features/lessons/figures/LessonFigure.jsx
//
// One way to draw any lesson figure (2026-11-19): a `type` picks the kit's
// drawing (plot, phasor, circuit, blocks, and since 2026-12-26 clock, venn, bars,
// pascal, tanks, lever); `move` gives it sliders (MovingFigure). A `figure` id is a Units and tools ›
// Shapes drawing, as the first lessons used. Loaded lazily, so only lessons
// with a figure fetch the kit.
import ShapeFigure from '../../conversion/shapes/ShapeFigure';
import Blocks from './Blocks';
import Bars from './Bars';
import Circuit from './Circuit';
import Clock from './Clock';
import Lever from './Lever';
import MovingFigure from './MovingFigure';
import Pascal from './Pascal';
import Phasor from './Phasor';
import Plot from './Plot';
import Tanks from './Tanks';
import Venn from './Venn';

const KINDS = { plot: Plot, phasor: Phasor, circuit: Circuit, blocks: Blocks, clock: Clock, venn: Venn, bars: Bars, pascal: Pascal, tanks: Tanks, lever: Lever };

export default function LessonFigure({ type, move, ...spec }) {
  if (type == null) return <ShapeFigure {...spec} />;
  const Drawing = KINDS[type];
  if (!Drawing) throw new Error(`No lesson figure of type "${type}".`);
  return move ? <MovingFigure Drawing={Drawing} spec={spec} move={move} /> : <Drawing {...spec} />;
}
