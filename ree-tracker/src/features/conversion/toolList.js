// src/features/conversion/toolList.js
//
// The tools there are, by the kind of problem they're for. Names and search
// words only: the tools themselves are in BoardTools, loaded when opened, and
// the search needs these before that.
import { GROUP_TONE } from './unitTiles';

export const TOOL_GROUPS = [
  { id: 'circuits', label: 'Circuits', tone: GROUP_TONE.electrical },
  { id: 'machines', label: 'Machines', tone: GROUP_TONE.electrical },
  { id: 'power', label: 'Power systems', tone: GROUP_TONE.electrical },
  { id: 'thermofluids', label: 'Thermodynamics and fluids', tone: GROUP_TONE.thermo },
  { id: 'mechanics', label: 'Mechanics of materials', tone: GROUP_TONE.mechanics },
  { id: 'economics', label: 'Economics', tone: GROUP_TONE.general },
  { id: 'general', label: 'Every subject', tone: GROUP_TONE.general },
];

const EC1 = { subject: 'EE', topic: 'Electric Circuits 1' };
const EC2 = { subject: 'EE', topic: 'Electric Circuits 2' };
const THERMO = { subject: 'ESAS', topic: 'Basic Thermodynamics' };
const FLUIDS = { subject: 'ESAS', topic: 'Fluid Mechanics' };
const MATERIALS = { subject: 'ESAS', topic: 'Fundamentals of Deformable Bodies' };
const ECONOMICS = { subject: 'ESAS', topic: 'Engineering Economics' };

// `words`: what someone might type for it that isn't in its name.
// `subject` and `topic`: where "Try a board problem" goes.
export const TOOLS = [
  { id: 'rlc', group: 'circuits', label: 'RLC circuit', about: 'Impedance and current', words: 'series parallel reactance resistor inductor capacitor xl xc phase angle ac', ...EC2 },
  { id: 'resonance', group: 'circuits', label: 'Resonance', about: 'Frequency, Q, bandwidth', words: 'resonant tuned quality factor lc', ...EC2 },
  { id: 'phasor', group: 'circuits', label: 'Phasor', about: 'Polar and rectangular, drawn', words: 'complex number impedance angle magnitude vector', ...EC2 },
  { id: 'deltawye', group: 'circuits', label: 'Δ and Y', about: 'Impedance, either way', words: 'delta wye star tee pi transformation', ...EC1 },
  { id: 'resistor', group: 'circuits', label: 'Resistor colours', about: '4 and 5 bands', words: 'color code ohm tolerance', ...EC1 },
  { id: 'motor', group: 'machines', label: 'Motor speed', about: 'Slip, poles and torque', words: 'synchronous induction rpm rotor frequency horsepower', subject: 'EE', topic: 'Electrical Machinery 2' },
  { id: 'transformer', group: 'machines', label: 'Transformer', about: 'Turns, regulation, efficiency', words: 'ratio primary secondary referred impedance core copper loss', subject: 'EE', topic: 'Electrical Machinery 2' },
  { id: 'triangle', group: 'power', label: 'Power triangle', about: 'P, Q, S and power factor', words: 'real reactive apparent kva kvar pf', ...EC2 },
  { id: 'pfcorrection', group: 'power', label: 'Correct the pf', about: 'Capacitor to add', words: 'power factor correction improve kvar capacitance bank', ...EC2 },
  { id: 'threephase', group: 'power', label: 'Three-phase', about: 'Line and phase values', words: '3 phase voltage current wye delta power', ...EC2 },
  { id: 'voltagedrop', group: 'power', label: 'Voltage drop', about: 'Wire size and length', words: 'conductor resistivity feeder branch circuit percent', subject: 'EE', topic: 'Electrical System & Illumination Design' },
  { id: 'perunit', group: 'power', label: 'Per unit', about: 'Change of base', words: 'pu mva kv impedance', subject: 'EE', topic: 'Power System Analysis' },
  { id: 'awg', group: 'power', label: 'Wire gauge', about: 'AWG to mm² and cmil', words: 'conductor size cable circular mil', subject: 'EE', topic: 'Electrical System & Illumination Design' },
  { id: 'gas', group: 'thermofluids', label: 'Ideal gas', about: 'PV = mRT, two states', words: 'pressure volume temperature mass boyle charles combined law', ...THERMO },
  { id: 'gasprocess', group: 'thermofluids', label: 'Gas process', about: 'Work, final P and T', words: 'isothermal adiabatic isentropic polytropic isobaric compression expansion', ...THERMO },
  { id: 'bernoulli', group: 'thermofluids', label: 'Bernoulli', about: 'Pressure, speed, height', words: 'energy equation head fluid torricelli', ...FLUIDS },
  { id: 'pipeflow', group: 'thermofluids', label: 'Pipe flow', about: 'Flow, Reynolds, head loss', words: 'laminar turbulent darcy weisbach friction continuity discharge', ...FLUIDS },
  { id: 'stress', group: 'mechanics', label: 'Stress and strain', about: 'Stretch, heat, shafts', words: 'hooke elongation deformation thermal expansion torsion shear young modulus', ...MATERIALS },
  { id: 'beam', group: 'mechanics', label: 'Simple beams', about: 'Moment and deflection', words: 'cantilever supported uniform load shear bending', ...MATERIALS },
  { id: 'interest', group: 'economics', label: 'Interest', about: 'Compound, simple, effective', words: 'future present worth nominal rate money', ...ECONOMICS },
  { id: 'annuity', group: 'economics', label: 'Annuity', about: 'Payments and table factors', words: 'sinking fund capital recovery loan amortization f/p p/f f/a a/f p/a a/p compound interest factors', ...ECONOMICS },
  { id: 'drill', group: 'general', label: 'Convert this', about: 'Ten quick conversions', words: 'drill quiz game practice speed units multiplier' },
  { id: 'equivalents', group: 'general', label: 'Equivalents and constants', about: 'atm, hp, BTU, kcal, g, R', words: 'known by heart gravity gas water air' },
];
