// The moving drawings of Library › Lessons › Electric Circuits 1 (2026-12-26): what each
// one's sliders change, what to read off, and its questions (figures/MovingFigure.jsx says
// how). The lesson file places them; movingFigures.test.js checks every setting, and the
// lesson's own numbers against its worked answers.
//
// `at` gets the figure as the lesson wrote it, so a circuit keeps its layout and only its
// labels change (relabel, by the part's position). Current in `flow` runs round a path of
// grid points; the strongest a figure can make moves at full speed.
import { colourOf } from '../figures/figureMath';
import { flowOf, num, relabel } from '../figures/moving';

const V = (v) => `${num(v)} V`;
const A = (v) => `${num(v)} A`;
const ohm = (v) => `${num(v)} Ω`;

// The four sides of a one-loop circuit three (or four) columns wide.
const loop = (cols) => [[0, 2], [0, 0], [cols, 0], [cols, 2], [0, 2]];

export const battery = {
  controls: [
    { id: 'RL', label: 'Load', min: 0.5, max: 6, step: 0.1, start: 2.3, unit: 'Ω' },
    { id: 'r', label: 'Inside the battery', min: 0.1, max: 1, step: 0.1, start: 0.1, unit: 'Ω' },
  ],
  at: ({ RL, r }, { parts }) => ({ parts: relabel(parts, { 0: '12 V', 1: ohm(r), 3: ohm(RL) }), flow: flowOf([[loop(3), 12 / (RL + r)]], 16) }),
  read: ({ RL, r }) => {
    const I = 12 / (RL + r);
    return [['Current', A(I)], ['Lost inside', V(I * r)], ['Terminal voltage', V(I * RL)]];
  },
  tasks: [
    { ask: 'With 0.1 Ω inside, find the load that pulls the terminals down to 11 V.', done: ({ RL, r }) => r === 0.1 && RL === 1.1, why: 'The battery then gives 10 A, and 10 A through 0.1 Ω loses 1 V before it gets out.' },
    { ask: 'An old battery has more resistance inside. Raise it to 1 Ω.', done: ({ r }) => r === 1, why: 'The same load now sees far less of the 12 V. That is why a weak battery reads fine with nothing connected, and fails under load.' },
  ],
};

const copper = (t) => (234.5 + t) / 254.5;
export const wireHeat = {
  controls: [{ id: 't', label: 'Temperature', min: -200, max: 100, step: 1, start: 20, unit: '°C' }],
  at: ({ t }) => ({ marks: [{ at: [t, copper(t)], label: `${num(copper(t), 3)} Ω` }, { x: -234.5, label: 'T = −234.5 °C' }] }),
  read: ({ t }) => [['Resistance', `${num(copper(t), 3)} Ω`], ['Against 20 °C', `${copper(t) >= 1 ? '+' : ''}${num((copper(t) - 1) * 100, 1)}%`]],
  tasks: [
    { ask: 'Find where the resistance is up by 20%.', done: ({ t }) => Math.abs(copper(t) - 1.2) < 0.002, why: '(234.5 + t) must be 1.2 × 254.5 = 305.4, so t is about 71 °C: an ordinary running temperature for a machine.' },
    { ask: 'Cool it until the resistance is half.', done: ({ t }) => Math.abs(copper(t) - 0.5) < 0.002, why: 'About −107 °C: halfway from 20 °C to −234.5 °C, since the line is straight.' },
  ],
};

export const divider = {
  controls: [
    { id: 'E', label: 'Source', min: 3, max: 24, step: 1, start: 12, unit: 'V' },
    { id: 'R1', label: 'R₁, on top', min: 1, max: 10, step: 1, start: 2, unit: 'kΩ' },
    { id: 'R2', label: 'R₂, at the side', min: 1, max: 10, step: 1, start: 4, unit: 'kΩ' },
  ],
  at: ({ E, R1, R2 }, { parts }) => ({ parts: relabel(parts, { 0: V(E), 1: `${R1} kΩ`, 2: [`${R2} kΩ`, V((E * R2) / (R1 + R2))] }), flow: flowOf([[loop(3), E / (R1 + R2)]], 8) }),
  read: ({ E, R1, R2 }) => [['Current', `${num(E / (R1 + R2))} mA`], ['Across R₁', V((E * R1) / (R1 + R2))], ['Across R₂', V((E * R2) / (R1 + R2))]],
  tasks: [
    { ask: 'Give R₂ exactly a quarter of the source’s voltage.', done: ({ R1, R2 }) => R1 === 3 * R2, why: 'R₂ must be a quarter of the total resistance, so R₁ is three times R₂. The source’s voltage doesn’t matter.' },
    { ask: 'Get 4 mA from the 24 V setting.', done: ({ E, R1, R2 }) => E === 24 && R1 + R2 === 6, why: '24 V ÷ 4 mA = 6 kΩ in all. How it is split changes the voltages, never the current.' },
  ],
};

export const splitter = {
  controls: [
    { id: 'I', label: 'Source', min: 1, max: 12, step: 1, start: 6, unit: 'A' },
    { id: 'R1', label: 'R₁, in the middle', min: 1, max: 12, step: 1, start: 3, unit: 'Ω' },
    { id: 'R2', label: 'R₂, on the right', min: 1, max: 12, step: 1, start: 6, unit: 'Ω' },
  ],
  at: ({ I, R1, R2 }, { parts }) => {
    const I1 = (I * R2) / (R1 + R2);
    return {
      parts: relabel(parts, { 0: A(I), 3: ohm(R1), 5: ohm(R2) }),
      flow: flowOf([[[[2, 2], [0, 2], [0, 0], [2, 0]], I], [[[2, 0], [2, 2]], I1], [[[2, 0], [4, 0], [4, 2], [2, 2]], I - I1]], 12),
    };
  },
  read: ({ I, R1, R2 }) => [['Through R₁', A((I * R2) / (R1 + R2))], ['Through R₂', A((I * R1) / (R1 + R2))], ['Across both', V((I * R1 * R2) / (R1 + R2))]],
  tasks: [
    { ask: 'Split the current evenly.', done: ({ R1, R2 }) => R1 === R2, why: 'Equal resistances share equally, whatever their size.' },
    { ask: 'Send three quarters of it through R₁.', done: ({ R1, R2 }) => R2 === 3 * R1, why: 'The current prefers the smaller resistance: R₁’s share is R₂ ÷ (R₁ + R₂), with the other one on top.' },
  ],
};

/** The lesson's two-node circuit, for any source values. */
export const twoNodes = ({ E, I }) => {
  const a = (36 / 31) * (E / 2 + (2 / 3) * I);
  return { a, b: (2 / 3) * a + 2 * I };
};
const twoNodeFlow = ({ E, I }, full = 7) => {
  const { a, b } = twoNodes({ E, I });
  const [s, ab] = [(E - a) / 2, (a - b) / 3];
  return flowOf([
    [[[2, 2], [0, 2], [0, 0], [2, 0]], s],
    [[[2, 0], [2, 2]], a / 4],
    [[[2, 0], [4, 0]], ab],
    [[[4, 0], [4, 2]], b / 6],
    [[[4, 2], [2, 2]], ab],
    ...(I > 0 ? [[[[4, 2], [6, 2], [6, 0], [4, 0]], I]] : []),
  ], full);
};
export const nodes = {
  controls: [
    { id: 'E', label: 'Voltage source', min: 0, max: 24, step: 1, start: 12, unit: 'V' },
    { id: 'I', label: 'Current source', min: 0, max: 4, step: 0.5, start: 1, unit: 'A' },
  ],
  at: (v, { parts }) => ({ parts: relabel(parts, { 0: V(v.E), 6: A(v.I) }), flow: twoNodeFlow(v) }),
  read: (v) => {
    const { a, b } = twoNodes(v);
    return [['Node A', V(a)], ['Node B', V(b)], ['A to B', A((a - b) / 3)]];
  },
  tasks: [
    { ask: 'Bring A and B to the same voltage, with the voltage source on.', done: (v) => v.E > 0 && Math.abs(twoNodes(v).a - twoNodes(v).b) < 1e-6, why: 'No difference, no current: the 3 Ω between them carries nothing, as if it weren’t there.' },
    { ask: 'Push current backwards into the voltage source.', done: (v) => twoNodes(v).a > v.E, why: 'Node A now sits above the source, so its current reverses: the current source is charging it.' },
  ],
};

export const meshPair = ({ E1, E2 }) => ({ i1: (7 * E1 - 4 * E2) / 26, i2: (4 * E1 - 6 * E2) / 26 });
export const meshes = {
  controls: [
    { id: 'E1', label: 'Left source', min: 0, max: 20, step: 1, start: 10, unit: 'V' },
    { id: 'E2', label: 'Right source', min: 0, max: 20, step: 1, start: 5, unit: 'V' },
  ],
  at: (v, { parts }) => {
    const { i1, i2 } = meshPair(v);
    return {
      parts: relabel(parts, { 0: V(v.E1), 4: V(v.E2) }),
      flow: flowOf([[[[2, 2], [0, 2], [0, 0], [2, 0]], i1], [[[2, 0], [2, 2]], i1 - i2], [[[2, 0], [4, 0], [4, 2], [2, 2]], i2]], 5.4),
    };
  },
  read: (v) => {
    const { i1, i2 } = meshPair(v);
    return [['Mesh current 1', A(i1)], ['Mesh current 2', A(i2)], ['Down the 4 Ω', A(i1 - i2)]];
  },
  tasks: [
    { ask: 'Stop the right mesh’s current, with the left source on.', done: (v) => v.E1 > 0 && Math.abs(meshPair(v).i2) < 1e-9, why: 'The right source now equals the voltage across the shared 4 Ω, so nothing is left to drive the 3 Ω.' },
    { ask: 'Now make the right mesh’s current run backwards.', done: (v) => meshPair(v).i2 < 0, why: 'A negative mesh current isn’t a mistake: it runs against the direction you drew. Keep the sign and carry on.' },
  ],
};

export const superMesh = ({ E, I }) => ({ i1: (E - 8 * I) / 12, i2: (E - 8 * I) / 12 + I });
export const shared = {
  controls: [
    { id: 'E', label: 'Voltage source', min: 0, max: 24, step: 1, start: 20, unit: 'V' },
    { id: 'I', label: 'Shared current source', min: 0, max: 3, step: 0.5, start: 2, unit: 'A' },
  ],
  at: (v, { parts }) => {
    const { i1, i2 } = superMesh(v);
    return {
      parts: relabel(parts, { 0: V(v.E), 2: A(v.I) }),
      flow: flowOf([[[[2, 2], [0, 2], [0, 0], [2, 0]], i1], [[[2, 2], [2, 0]], v.I], [[[2, 0], [4, 0], [4, 2], [2, 2]], i2]], 4),
    };
  },
  read: (v) => {
    const { i1, i2 } = superMesh(v);
    return [['Left mesh', A(i1)], ['Right mesh', A(i2)], ['Their difference', A(i2 - i1)]];
  },
  tasks: [
    { ask: 'Find a setting where the voltage source delivers nothing, while still on.', done: (v) => v.E > 0 && Math.abs(superMesh(v).i1) < 1e-9, why: 'The shared source feeds the whole right side by itself: E = 8 × its current. The difference between the meshes is still fixed by that source.' },
  ],
};

export const voltageAlone = {
  controls: [{ id: 'E', label: 'Voltage source', min: 0, max: 24, step: 1, start: 12, unit: 'V' }],
  at: ({ E }, { parts }) => ({ parts: relabel(parts, { 0: V(E) }), flow: twoNodeFlow({ E, I: 0 }) }),
  read: ({ E }) => [['Its part of A', V(twoNodes({ E, I: 0 }).a)], ['Its part of B', V(twoNodes({ E, I: 0 }).b)]],
  tasks: [{ ask: 'Double the source to 24 V.', done: ({ E }) => E === 24, why: 'Every voltage and current doubled with it. That is linearity, and it is why the parts can be added.' }],
};

export const currentAlone = {
  controls: [{ id: 'I', label: 'Current source', min: 0, max: 4, step: 0.5, start: 1, unit: 'A' }],
  at: ({ I }, { parts }) => ({ parts: relabel(parts, { 6: A(I) }), flow: twoNodeFlow({ E: 0, I }) }),
  read: ({ I }) => [['Its part of A', V(twoNodes({ E: 0, I }).a)], ['Its part of B', V(twoNodes({ E: 0, I }).b)]],
  tasks: [{ ask: 'Make this source alone put 7.55 V on B.', done: ({ I }) => I === 3, why: 'Three times the current, three times the 2.52 V. No new equations needed: scale the answer you have.' }],
};

export const sameSource = {
  controls: [
    { id: 'E', label: 'Voltage source', min: 2, max: 24, step: 1, start: 12, unit: 'V' },
    { id: 'R', label: 'Its resistance', min: 1, max: 8, step: 1, start: 2, unit: 'Ω' },
  ],
  at: ({ E, R }, { parts }) => ({ parts: relabel(parts, { 0: V(E), 1: ohm(R), 3: A(E / R), 5: ohm(R) }) }),
  read: ({ E, R }) => [['Nothing connected, both', V(E)], ['Shorted, both', A(E / R)], ['Into 4 Ω, both', A(E / (R + 4))]],
  tasks: [
    { ask: 'Make the current form read 3 A beside 4 Ω.', done: ({ E, R }) => E === 12 && R === 4, why: '12 V ÷ 4 Ω = 3 A. The resistance is the same in both forms: it only moves from in line to alongside.' },
  ],
};

export const thevenin = {
  controls: [
    { id: 'E', label: 'V (Thévenin)', min: 2, max: 40, step: 2, start: 12, unit: 'V' },
    { id: 'R', label: 'R (Thévenin)', min: 1, max: 10, step: 1, start: 4, unit: 'Ω' },
    { id: 'RL', label: 'Load', min: 1, max: 20, step: 1, start: 8, unit: 'Ω' },
  ],
  at: ({ E, R, RL }, { parts }) => ({ parts: relabel(parts, { 0: V(E), 1: ohm(R), 3: ohm(RL) }), flow: flowOf([[loop(3.5), E / (R + RL)]], 8) }),
  read: ({ E, R, RL }) => [['Load current', A(E / (R + RL))], ['Load voltage', V((E * RL) / (R + RL))], ['Norton current', A(E / R)]],
  tasks: [
    { ask: 'Find a load that gets exactly half the Thévenin voltage.', done: ({ R, RL }) => R === RL, why: 'The two resistances are equal, so they share evenly. A handy way to measure R in the lab, and the load that takes the most power.' },
    { ask: 'Push 4 A into a 6 Ω load.', done: ({ E, R, RL }) => RL === 6 && Math.abs(E / (R + RL) - 4) < 1e-9, why: 'Any pair with E = 4(R + 6) does it. The load can’t tell which circuit is behind the terminals.' },
  ],
};

const loadPower = (RL, Rs) => (100 * RL) / (Rs + RL) ** 2;
export const matching = {
  controls: [
    { id: 'RL', label: 'Load', min: 1, max: 24, step: 1, start: 12, unit: 'Ω' },
    { id: 'Rs', label: 'The source’s resistance', min: 2, max: 10, step: 1, start: 4, unit: 'Ω' },
  ],
  at: ({ RL, Rs }) => ({
    y: [0, Math.max(7.5, (25 / Rs) * 1.2)],
    series: [{ f: (x) => loadPower(x, Rs), label: 'P_L', area: true }],
    marks: [{ at: [RL, loadPower(RL, Rs)], label: `${num(loadPower(RL, Rs))} W` }],
  }),
  read: ({ RL, Rs }) => [['Load power', `${num(loadPower(RL, Rs))} W`], ['Current', A(10 / (Rs + RL))], ['Efficiency', `${num((100 * RL) / (Rs + RL), 0)}%`]],
  tasks: [
    { ask: 'Find the load that takes the most power.', done: ({ RL, Rs }) => RL === Rs, why: 'The load matches the source’s own resistance. Half the power is lost inside, so it is the most power, not the best efficiency.' },
    { ask: 'With 4 Ω in the source, which larger load takes just as much as 2 Ω?', done: ({ RL, Rs }) => Rs === 4 && RL === 8, why: 'Both take 5.56 W. Loads either side of the peak pair up when their product is Rs²: 2 × 8 = 16.' },
  ],
};

export const wyeOf = ({ ab, bc, ca }) => {
  const s = ab + bc + ca;
  return { a: (ab * ca) / s, b: (ab * bc) / s, c: (bc * ca) / s };
};
export const deltaWye = {
  controls: [
    { id: 'ab', label: 'Delta, a to b', min: 5, max: 60, step: 5, start: 30, unit: 'Ω' },
    { id: 'bc', label: 'Delta, b to c', min: 5, max: 60, step: 5, start: 60, unit: 'Ω' },
    { id: 'ca', label: 'Delta, c to a', min: 5, max: 60, step: 5, start: 30, unit: 'Ω' },
  ],
  at: (v, { parts }) => {
    const y = wyeOf(v);
    return { parts: relabel(parts, { 0: ohm(v.ab), 1: ohm(v.ca), 2: ohm(v.bc), 4: ohm(y.a), 5: ohm(y.b), 6: ohm(y.c) }) };
  },
  read: (v) => {
    const y = wyeOf(v);
    return [['Wye, at a', ohm(y.a)], ['Wye, at b', ohm(y.b)], ['Wye, at c', ohm(y.c)]];
  },
  tasks: [
    { ask: 'Make a delta whose wye is 10 Ω in every arm.', done: ({ ab, bc, ca }) => ab === 30 && bc === 30 && ca === 30, why: 'A balanced delta is three times its wye. Worth knowing cold: it settles most balanced three-phase items.' },
    { ask: 'Make the arm at b three times the arm at a.', done: (v) => Math.abs(wyeOf(v).b - 3 * wyeOf(v).a) < 1e-9, why: 'Each arm is the product of the two delta sides meeting there, over the sum. So b ÷ a is just the side bc over the side ca.' },
  ],
};

/** The bridge's two middle nodes, for R₁ = 10, R₂ = 20, R₅ = 10 Ω on 30 V. */
export const bridgeAt = ({ R3, R4 }) => {
  // c: (30 − c)/10 = c/20 + (c − d)/10;  d: (30 − d)/R3 + (c − d)/10 = d/R4.
  const [p, q] = [1 / 10 + 1 / 20 + 1 / 10, 1 / R3 + 1 / R4 + 1 / 10];
  const det = p * q - 0.01;
  const c = (3 * q + 0.1 * (30 / R3)) / det;
  const d = (p * (30 / R3) + 0.1 * 3) / det;
  return { c, d, i5: (c - d) / 10 };
};
export const bridge = {
  controls: [
    { id: 'R3', label: 'R₃, lower left', min: 5, max: 40, step: 5, start: 20, unit: 'Ω' },
    { id: 'R4', label: 'R₄, lower right', min: 5, max: 80, step: 5, start: 10, unit: 'Ω' },
  ],
  at: (v, { parts }) => {
    const { c, d, i5 } = bridgeAt(v);
    const [i1, i2, i3, i4] = [(30 - c) / 10, c / 20, (30 - d) / v.R3, d / v.R4];
    return {
      parts: relabel(parts, { 1: '10 Ω', 2: '20 Ω', 3: ohm(v.R3), 4: ohm(v.R4), 5: '10 Ω', 9: '30 V' }),
      flow: flowOf([
        [[[1, 1], [1, 0], [3, 0]], i1], [[[3, 0], [5, 0], [5, 2]], i2],
        [[[1, 1], [1, 2], [3, 2]], i3], [[[3, 2], [5, 2]], i4],
        [[[3, 0], [3, 2]], i5], [[[5, 2], [5, 3.5], [0, 3.5], [0, 1], [1, 1]], i1 + i3],
      ], 3.5),
    };
  },
  read: (v) => {
    const { c, d, i5 } = bridgeAt(v);
    return [['Top of R₅', V(c)], ['Foot of R₅', V(d)], ['Down R₅', A(i5)]];
  },
  tasks: [
    { ask: 'Balance the bridge: no current in R₅.', done: ({ R3, R4 }) => R4 === 2 * R3, why: 'R₁/R₂ = R₃/R₄, 10/20 here. The two middle nodes sit at the same voltage, so R₅ can be taken out or shorted, and the rest is series and parallel.' },
    { ask: 'Turn the current in R₅ around, so it runs up.', done: (v) => bridgeAt(v).i5 < 0 && v.R4 !== 2 * v.R3, why: 'The lower node now sits higher. That change of sign is what a bridge meter reads.' },
  ],
};

export const inverter = {
  controls: [
    { id: 'vin', label: 'Input', min: -1, max: 1, step: 0.1, start: 0.5, unit: 'V' },
    { id: 'R1', label: 'R₁, at the input', min: 1, max: 20, step: 1, start: 10, unit: 'kΩ' },
    { id: 'Rf', label: 'Rf, the feedback', min: 5, max: 100, step: 5, start: 20, unit: 'kΩ' },
  ],
  at: ({ vin, R1, Rf }, { parts, nodes: names }) => ({
    parts: relabel(parts, { 0: `${R1} kΩ`, 3: `${Rf} kΩ` }),
    nodes: [{ ...names[0], label: V(vin) }, { ...names[1], label: V((-Rf / R1) * vin) }],
    flow: flowOf([[[[0.5, 1.5], [2.5, 1.5], [2.5, 0], [5.5, 0], [5.5, 2]], vin / R1]], 0.12),
  }),
  read: ({ vin, R1, Rf }) => [['Gain −Rf ÷ R₁', num(-Rf / R1)], ['Output', V((-Rf / R1) * vin)], ['Through both resistors', `${num(vin / R1, 3)} mA`]],
  tasks: [
    { ask: 'Set a gain of −5.', done: ({ R1, Rf }) => Rf === 5 * R1, why: 'Only the ratio matters. The minus input stays at 0 V and takes no current, so R₁’s current has nowhere to go but through the feedback.' },
    { ask: 'Make the output positive.', done: ({ vin }) => vin < 0, why: 'A negative input: this amplifier always turns the sign over, and the current runs the other way.' },
  ],
};

export const seriesCaps = {
  controls: [
    { id: 'C1', label: 'First capacitor', min: 1, max: 12, step: 1, start: 2, unit: 'µF' },
    { id: 'C2', label: 'Second capacitor', min: 1, max: 12, step: 1, start: 6, unit: 'µF' },
  ],
  at: ({ C1, C2 }, { parts }) => ({ parts: relabel(parts, { 1: [`${C1} µF`, V((12 * C2) / (C1 + C2))], 2: [`${C2} µF`, V((12 * C1) / (C1 + C2))] }) }),
  read: ({ C1, C2 }) => [['Together', `${num((C1 * C2) / (C1 + C2))} µF`], ['Charge on each', `${num((12 * C1 * C2) / (C1 + C2))} µC`]],
  tasks: [
    { ask: 'Give the second capacitor 8 of the 12 V.', done: ({ C1, C2 }) => C1 === 2 * C2, why: 'Same charge on both, and V = Q/C: half the capacitance takes twice the voltage. The opposite of resistors.' },
    { ask: 'Make the pair worth exactly 3 µF.', done: ({ C1, C2 }) => C1 * C2 === 3 * (C1 + C2), why: 'Capacitors in series combine like resistors in parallel: 6 and 6, or 4 and 12.' },
  ],
};

export const switchClosed = {
  controls: [{ id: 't', label: 'Time since it closed', min: 0, max: 6, step: 0.1, start: 0, unit: 'ms' }],
  at: ({ t }, { parts }) => {
    const v = 10 - 8 * Math.exp(-t);
    return {
      parts: relabel(parts, { 1: t > 0 ? 'closed' : 't = 0', 3: ['1 µF', V(v)] }).map((p, i) => (i === 1 ? [...p.slice(0, 4), { closed: t > 0 }] : p)),
      flow: t > 0 ? flowOf([[loop(3.5), 10 - v]], 8) : [],
    };
  },
  read: ({ t }) => [['Capacitor', V(10 - 8 * Math.exp(-t))], ['Current', t > 0 ? `${num(8 * Math.exp(-t))} mA` : '0 mA'], ['Still to go', V(8 * Math.exp(-t))]],
  tasks: [
    { ask: 'Close the switch and stop at one time constant.', done: ({ t }) => t === 1, why: 'RC = 1 ms. The capacitor has covered 63.2% of the 8 V it had to go, and the current is down to 36.8%.' },
    { ask: 'Go on until it is as good as finished.', done: ({ t }) => t >= 5, why: 'After five time constants less than 1% is left. The dots have all but stopped: a full capacitor passes no dc.' },
  ],
};

export const charging = {
  controls: [
    { id: 'R', label: 'Resistor', min: 0.5, max: 4, step: 0.5, start: 1, unit: 'kΩ' },
    { id: 'C', label: 'Capacitor', min: 0.5, max: 4, step: 0.5, start: 1, unit: 'µF' },
    { id: 'v0', label: 'Voltage at the start', min: 0, max: 10, step: 1, start: 2, unit: 'V' },
  ],
  at: ({ R, C, v0 }) => {
    const tau = R * C;
    const v = (t) => 10 - (10 - v0) * Math.exp(-t / tau);
    return {
      series: [{ f: v, label: 'v_C', area: true }],
      marks: [...(tau <= 5 ? [{ at: [tau, v(tau)], label: `${V(v(tau))} at τ` }] : []), { y: 10, label: 'v(∞) = 10 V' }],
    };
  },
  read: ({ R, C, v0 }) => [['Time constant RC', `${num(R * C)} ms`], ['After one', V(10 - (10 - v0) * Math.exp(-1))], ['Settled by about', `${num(5 * R * C)} ms`]],
  tasks: [
    { ask: 'Make it three times slower.', done: ({ R, C }) => R * C === 3, why: 'Only the product RC sets the speed. The starting and final voltages are untouched.' },
    { ask: 'Pick a starting voltage where nothing happens at all.', done: ({ v0 }) => v0 === 10, why: 'It starts at its final value. The exponential only ever carries the difference between the two.' },
  ],
};

/** The current of 1 H and 1 F in series with R, switched onto 1 V. */
export const ring = (R) => (t) => {
  const a = R / 2;
  if (Math.abs(a - 1) < 1e-9) return t * Math.exp(-t);
  const w = Math.sqrt(Math.abs(1 - a * a));
  return (Math.exp(-a * t) * (a < 1 ? Math.sin(w * t) : Math.sinh(w * t))) / w;
};
export const damping = {
  controls: [{ id: 'R', label: 'Resistance', min: 0, max: 6, step: 0.1, start: 0.4, unit: 'Ω' }],
  at: ({ R }) => ({
    series: [
      { f: ring(R), label: `R = ${num(R)} Ω`, area: true, colour: colourOf(0) },
      { f: ring(2), label: 'critical, 2 Ω', dashed: true, colour: colourOf(1) },
    ],
  }),
  read: ({ R }) => [
    ['It is', R === 0 ? 'undamped' : R < 2 ? 'underdamped' : R === 2 ? 'critically damped' : 'overdamped'],
    ['α = R/2L', `${num(R / 2)} a second`],
    ['Rings at', R < 2 ? `${num(Math.sqrt(1 - (R * R) / 4), 3)} rad/s` : 'no ringing'],
  ],
  tasks: [
    { ask: 'Find the least resistance that stops it swinging below zero.', done: ({ R }) => R === 2, why: 'Critical damping: R = 2√(L/C) = 2 Ω. The fastest way back to zero without overshooting.' },
    { ask: 'Now take the resistance out altogether.', done: ({ R }) => R === 0, why: 'Nothing burns the energy, so the coil and the capacitor pass it back and forth for ever at 1/√(LC) = 1 rad/s.' },
  ],
};

export const series60 = ({ f, R, L }) => {
  const X = 2 * Math.PI * f * L * 1e-3;
  const Z = Math.hypot(R, X);
  return { X, Z, I: 100 / Z, lag: (Math.atan2(X, R) * 180) / Math.PI };
};
export const lagging = {
  controls: [
    { id: 'f', label: 'Frequency', min: 10, max: 120, step: 1, start: 60, unit: 'Hz' },
    { id: 'R', label: 'Resistor', min: 2, max: 30, step: 1, start: 10, unit: 'Ω' },
    { id: 'L', label: 'Inductor', min: 10, max: 100, step: 5, start: 50, unit: 'mH' },
  ],
  at: (v) => {
    const { X, I, lag } = series60(v);
    return {
      vectors: [
        { name: 'VR', mag: I * v.R, angle: 0, label: 'V_R' },
        { mag: I * X, angle: 90, from: 'VR', label: 'V_L' },
        { mag: 100, angle: lag, label: 'V', colour: 2 },
      ],
      arcs: [{ from: 0, to: lag, label: 'θ', r: 34 }],
    };
  },
  read: (v) => {
    const { X, I, lag } = series60(v);
    return [['Reactance 2πfL', ohm(X)], ['Current', A(I)], ['It lags by', `${num(lag, 1)}°`], ['Power factor', num(Math.cos((lag * Math.PI) / 180), 3)]];
  },
  tasks: [
    { ask: 'Make the current lag by 45°.', done: (v) => Math.abs(series60(v).lag - 45) < 0.6, why: 'The reactance equals the resistance, so the triangle has two equal sides. The power factor is then 0.707.' },
    { ask: 'With 10 Ω and 50 mH, halve the frequency to 30 Hz.', done: ({ f, R, L }) => f === 30 && R === 10 && L === 50, why: 'The reactance halves with it, so more current flows and it lags less. At dc a coil is just a wire.' },
  ],
};

/** The reactance of a coil and a capacitor side by side: + like a coil, − like a capacitor. */
export const sideBySide = ({ XL, XC }) => (XL === XC ? Infinity : (XL * XC) / (XC - XL));
export const tank = {
  controls: [
    { id: 'XL', label: 'Inductor', min: 2, max: 20, step: 1, start: 12, unit: 'Ω' },
    { id: 'XC', label: 'Capacitor', min: 2, max: 20, step: 1, start: 6, unit: 'Ω' },
  ],
  at: ({ XL, XC }, { parts }) => ({ parts: relabel(parts, { 3: `j${XL} Ω`, 4: `−j${XC} Ω` }) }),
  read: (v) => {
    const X = sideBySide(v);
    return [
      ['The pair acts as', Number.isFinite(X) ? `${X < 0 ? '−' : ''}j${num(Math.abs(X))} Ω` : 'an open circuit'],
      ['Like', !Number.isFinite(X) ? 'nothing at all' : X < 0 ? 'a capacitor' : 'a coil'],
      ['Source current', A(Number.isFinite(X) ? 120 / Math.hypot(8, X) : 0)],
    ];
  },
  tasks: [
    { ask: 'Make the pair draw nothing from the source.', done: ({ XL, XC }) => XL === XC, why: 'Parallel resonance. The two still carry current, passing the same energy back and forth between them; the source has nothing to add.' },
    { ask: 'Make the pair act like a coil.', done: ({ XL, XC }) => XC > XL, why: 'In parallel the smaller reactance carries more current and wins. In series it is the larger one.' },
  ],
};
