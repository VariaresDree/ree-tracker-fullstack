// src/features/conversion/toolList.js
//
// The tools there are, by the kind of problem they're for. Names and search
// words only: the tools themselves are in BoardTools, loaded when opened, and
// the search needs these before that.
import { GROUP_TONE } from './unitTiles';

export const TOOL_GROUPS = [
  { id: 'circuits', label: 'Circuits', tone: GROUP_TONE.electrical },
  { id: 'power', label: 'Power systems', tone: GROUP_TONE.electrical },
  { id: 'general', label: 'Every subject', tone: GROUP_TONE.general },
];

// `words`: what someone might type for it that isn't in its name.
export const TOOLS = [
  { id: 'phasor', group: 'circuits', label: 'Phasor', about: 'Polar and rectangular, drawn', words: 'complex number impedance angle magnitude vector' },
  { id: 'deltawye', group: 'circuits', label: 'Δ and Y', about: 'Impedance, either way', words: 'delta wye star tee pi transformation' },
  { id: 'resistor', group: 'circuits', label: 'Resistor colours', about: '4 and 5 bands', words: 'color code ohm tolerance' },
  { id: 'triangle', group: 'power', label: 'Power triangle', about: 'P, Q, S and power factor', words: 'real reactive apparent kva kvar pf' },
  { id: 'threephase', group: 'power', label: 'Three-phase', about: 'Line and phase values', words: '3 phase voltage current wye delta power' },
  { id: 'perunit', group: 'power', label: 'Per unit', about: 'Change of base', words: 'pu mva kv impedance' },
  { id: 'awg', group: 'power', label: 'Wire gauge', about: 'AWG to mm² and cmil', words: 'conductor size cable circular mil' },
  { id: 'equivalents', group: 'general', label: 'Equivalents and constants', about: 'atm, hp, BTU, kcal, g, R', words: 'known by heart gravity gas water air' },
];
