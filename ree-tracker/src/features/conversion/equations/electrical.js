// The electrical tools, as data for solve.js. tools.test.js holds each to a
// published example and to itself, whichever value is asked for.
const hz = { k: 'f', sym: 'f', name: 'Frequency', cat: 'frequency', base: 'Hz', start: '60' };
const R = { k: 'R', sym: 'R', name: 'Resistance', cat: 'resistance', base: 'Ω' };
const L = { k: 'L', sym: 'L', name: 'Inductance', cat: 'inductance', base: 'H', show: 'mH' };
const C = { k: 'C', sym: 'C', name: 'Capacitance', cat: 'capacitance', base: 'F', show: 'µF' };
const REACTANCES = [
  { k: 'XL', sym: 'XL', name: 'Inductive reactance', cat: 'resistance', base: 'Ω', form: '2*pi*{f}*{L}' },
  { k: 'XC', sym: 'XC', name: 'Capacitive reactance', cat: 'resistance', base: 'Ω', form: '1/(2*pi*{f}*{C})' },
];
const V = { k: 'V', sym: 'V', name: 'Voltage', cat: 'voltage', base: 'V', start: '100' };
const CURRENT = { k: 'I', sym: 'I', name: 'Current', cat: 'current', base: 'A', form: '{V}/{Z}' };
const pfOver1 = (...keys) => (v) => (keys.some((k) => v[k] > 1) ? 'Power factor can’t be more than 1.' : null);

// Each circuit with all three parts, or without its capacitor or its inductor.
const [XL, XC] = REACTANCES;
const rlcCircuit = (id, label, { l, c, parallel }) => {
  const x = parallel ? { both: '(1/{XL}-1/{XC})', l: '(1/{XL})', c: '(-1/{XC})' } : { both: '({XL}-{XC})', l: '{XL}', c: '(-{XC})' };
  const net = l && c ? x.both : l ? x.l : x.c;
  const size = l && c ? net : l ? x.l : parallel ? '(1/{XC})' : '{XC}'; // squared, so its sign doesn't matter
  const inFormula = parallel ? [l && '1 ÷ XL', c && '1 ÷ XC'] : [l && 'XL', c && 'XC'];
  const part = inFormula.filter(Boolean).join(' − ');
  const many = part.includes(' ');
  return {
    id, label, parallel, formula: parallel ? `1 ÷ Z = √((1 ÷ R)² + (${part})²)` : `Z = √(R² + ${many ? `(${part})` : part}²)`,
    vars: [
      { ...R, start: parallel ? '100' : '12' },
      l && { ...L, start: parallel ? '142' : '150' }, c && { ...C, start: parallel ? '20' : '100' },
      V, hz,
    ].filter(Boolean),
    outs: [
      l && XL, c && XC,
      { k: 'Z', sym: 'Z', name: 'Impedance', cat: 'resistance', base: 'Ω', form: parallel ? `1/sqrt((1/{R})^2+${size}^2)` : `sqrt({R}^2+${size}^2)` },
      CURRENT,
      { k: 'th', sym: 'θ', name: 'Phase angle', base: '°', any: true, form: parallel ? `atan({R}*${net})` : `atan(${net}/{R})` },
      { k: 'pf', sym: 'pf', name: 'Power factor', form: parallel ? '{Z}/{R}' : '{R}/{Z}' },
    ].filter(Boolean),
    say: ({ th }) => (Math.abs(th) < 0.01 ? 'In step: this is resonance, at unity power factor.' : th > 0 ? 'Lagging: current comes after voltage.' : 'Leading: current comes before voltage.'),
  };
};
const rlc = [
  rlcCircuit('series', 'Series R, L and C', { l: true, c: true }),
  rlcCircuit('seriesRL', 'Series R and L', { l: true }),
  rlcCircuit('seriesRC', 'Series R and C', { c: true }),
  rlcCircuit('parallel', 'Parallel R, L and C', { l: true, c: true, parallel: true }),
  rlcCircuit('parallelRL', 'Parallel R and L', { l: true, parallel: true }),
  rlcCircuit('parallelRC', 'Parallel R and C', { c: true, parallel: true }),
];

const F0 = { k: 'f0', sym: 'f₀', name: 'Resonant frequency', cat: 'frequency', base: 'Hz', form: '1/(2*pi*sqrt({L}*{C}))' };
const BW = { k: 'BW', sym: 'BW', name: 'Bandwidth', cat: 'frequency', base: 'Hz', form: '{f0}/{Q}' };
const resonance = [
  {
    id: 'series', label: 'Series', formula: 'f₀ = 1 ÷ (2π√(LC)), Q = √(L ÷ C) ÷ R, BW = f₀ ÷ Q',
    vars: [{ ...R, start: '30' }, { ...L, start: '20' }, { ...C, start: '2' }],
    outs: [F0, { k: 'Q', sym: 'Q', name: 'Quality factor', form: 'sqrt({L}/{C})/{R}' }, BW],
    say: () => 'At f₀ the impedance is lowest, just R, so the current is highest.',
  },
  {
    id: 'parallel', label: 'Parallel', formula: 'f₀ = 1 ÷ (2π√(LC)), Q = R√(C ÷ L), BW = f₀ ÷ Q',
    vars: [{ ...R, start: '1000' }, { ...L, start: '20' }, { ...C, start: '2' }],
    outs: [F0, { k: 'Q', sym: 'Q', name: 'Quality factor', form: '{R}*sqrt({C}/{L})' }, BW],
    say: () => 'At f₀ the impedance is highest, just R, so the line current is lowest.',
  },
  {
    id: 'part', label: 'Find L or C', formula: 'f₀ = 1 ÷ (2π√(LC))',
    vars: [{ ...F0, form: undefined, start: '795.775' }, { ...L, start: '20' }, { ...C, start: '2' }],
    forms: { f0: F0.form, L: '1/((2*pi*{f0})^2*{C})', C: '1/((2*pi*{f0})^2*{L})' },
  },
];

const SYNC = { k: 'Ns', sym: 'Ns', name: 'Synchronous speed', base: 'rpm', start: '1800' };
const SLIP = { k: 's', sym: 's', name: 'Slip', base: '%', any: true };
const motor = [
  {
    id: 'sync', label: 'Synchronous speed', formula: 'Ns = 120f ÷ P',
    vars: [SYNC, { k: 'f', sym: 'f', name: 'Frequency', base: 'Hz', start: '60' }, { k: 'P', sym: 'P', name: 'Poles', start: '4' }],
    forms: { Ns: '120*{f}/{P}', f: '{Ns}*{P}/120', P: '120*{f}/{Ns}' },
    check: ({ P }, find) => (find !== 'P' && P % 2 !== 0 ? 'Poles come in pairs, so P is 2, 4, 6…' : null),
    say: ({ P }, find) => (find === 'P' && Math.abs(P / 2 - Math.round(P / 2)) > 1e-6 ? 'Poles come in pairs, so no motor has this synchronous speed. If it’s the rotor’s speed, take the next synchronous speed above it.' : null),
  },
  {
    id: 'slip', label: 'Slip', formula: 's = (Ns − N) ÷ Ns',
    vars: [{ ...SLIP, start: '' }, SYNC, { k: 'N', sym: 'N', name: 'Rotor speed', base: 'rpm', any: true, start: '1750' }],
    forms: { s: '100*({Ns}-{N})/{Ns}', Ns: '{N}/(1-{s}/100)', N: '{Ns}*(1-{s}/100)' },
    say: ({ s }) => (s < 0 ? 'Slip below zero: it’s being driven, and works as a generator.' : s === 100 ? 'At standstill, slip is 100%.' : null),
  },
  {
    id: 'rotor', label: 'Rotor frequency', formula: 'fr = s f',
    vars: [{ k: 'fr', sym: 'fr', name: 'Rotor frequency', base: 'Hz', any: true, start: '' }, { ...SLIP, start: '2.778' }, { k: 'f', sym: 'f', name: 'Supply frequency', base: 'Hz', start: '60' }],
    forms: { fr: '{s}/100*{f}', s: '100*{fr}/{f}', f: '100*{fr}/{s}' },
  },
  {
    id: 'torque', label: 'Shaft torque', formula: 'T = P ÷ ω, and ω = 2πN ÷ 60', systems: true,
    vars: [
      { k: 'T', sym: 'T', name: 'Torque', cat: 'torque', base: { si: 'N·m', en: 'lb·ft' }, start: '' },
      { k: 'P', sym: 'P', name: 'Shaft power', cat: 'power', base: { si: 'W', en: 'hp(I)' }, show: { si: 'kW', en: 'hp(I)' }, start: { si: '7.5', en: '10' } },
      { k: 'N', sym: 'N', name: 'Speed', base: 'rpm', start: '1750' },
    ],
    forms: {
      T: { si: '60*{P}/(2*pi*{N})', en: '33000*{P}/(2*pi*{N})' },
      P: { si: '2*pi*{N}*{T}/60', en: '2*pi*{N}*{T}/33000' },
      N: { si: '60*{P}/(2*pi*{T})', en: '33000*{P}/(2*pi*{T})' },
    },
    note: 'In English units the 33 000 is 1 hp in ft·lbf a minute, which makes the familiar T = 5252 hp ÷ rpm.',
  },
];

const Vp = { k: 'Vp', sym: 'Vp', name: 'Primary voltage', cat: 'voltage', base: 'V', start: '2400' };
const Vs = { k: 'Vs', sym: 'Vs', name: 'Secondary voltage', cat: 'voltage', base: 'V', start: '240' };
const RATING = { k: 'S', sym: 'S', name: 'Rating', cat: 'apparent', base: 'VA', show: 'kVA', start: '10' };
const transformer = [
  {
    id: 'turns', label: 'Turns ratio', formula: 'Vp ÷ Vs = Np ÷ Ns', first: 'Vs',
    vars: [Vp, { ...Vs, start: '' }, { k: 'Np', sym: 'Np', name: 'Primary turns', start: '1000' }, { k: 'Ns', sym: 'Ns', name: 'Secondary turns', start: '100' }],
    forms: { Vp: '{Vs}*{Np}/{Ns}', Vs: '{Vp}*{Ns}/{Np}', Np: '{Ns}*{Vp}/{Vs}', Ns: '{Np}*{Vs}/{Vp}' },
  },
  {
    id: 'currents', label: 'Rated currents', formula: 'I = S ÷ V',
    vars: [RATING, Vp, Vs],
    outs: [
      { k: 'Ip', sym: 'Ip', name: 'Primary current', cat: 'current', base: 'A', form: '{S}/{Vp}' },
      { k: 'Is', sym: 'Is', name: 'Secondary current', cat: 'current', base: 'A', form: '{S}/{Vs}' },
    ],
    note: 'Single-phase. For a three-phase bank with line voltages, divide each by √3.',
  },
  {
    id: 'referred', label: 'Impedance seen from the primary', formula: 'Zp = a² Zs, and a = Np ÷ Ns',
    vars: [{ k: 'Zp', sym: 'Zp', name: 'Seen from the primary', cat: 'resistance', base: 'Ω', start: '' }, { k: 'Zs', sym: 'Zs', name: 'On the secondary', cat: 'resistance', base: 'Ω', start: '8' }, { k: 'a', sym: 'a', name: 'Turns ratio', start: '10' }],
    forms: { Zp: '{a}^2*{Zs}', Zs: '{Zp}/{a}^2', a: 'sqrt({Zp}/{Zs})' },
  },
  {
    id: 'regulation', label: 'Regulation', formula: 'VR = (Vnl − Vfl) ÷ Vfl',
    vars: [{ k: 'VR', sym: 'VR', name: 'Regulation', base: '%', any: true, start: '' }, { k: 'Vnl', sym: 'Vnl', name: 'No-load voltage', cat: 'voltage', base: 'V', start: '240' }, { k: 'Vfl', sym: 'Vfl', name: 'Full-load voltage', cat: 'voltage', base: 'V', start: '230' }],
    forms: { VR: '100*({Vnl}-{Vfl})/{Vfl}', Vnl: '{Vfl}*(1+{VR}/100)', Vfl: '{Vnl}/(1+{VR}/100)' },
    say: ({ VR }) => (VR < 0 ? 'Below zero: a leading load has pushed the voltage up.' : null),
  },
  {
    id: 'efficiency', label: 'Efficiency', formula: 'η = Pout ÷ (Pout + Pcore + x² Pcu)',
    vars: [
      RATING,
      { k: 'pf', sym: 'pf', name: 'Power factor', start: '0.8' },
      { k: 'x', sym: 'x', name: 'Load', base: '%', start: '100' },
      { k: 'Pi', sym: 'Pcore', name: 'Core loss', cat: 'power', base: 'W', start: '100' },
      { k: 'Pc', sym: 'Pcu', name: 'Full-load copper loss', cat: 'power', base: 'W', start: '400' },
    ],
    outs: [
      { k: 'Po', sym: 'Pout', name: 'Output', cat: 'power', base: 'W', show: 'kW', form: '{x}/100*{S}*{pf}' },
      { k: 'Pl', sym: 'Ploss', name: 'Losses', cat: 'power', base: 'W', form: '{Pi}+({x}/100)^2*{Pc}' },
      { k: 'eff', sym: 'η', name: 'Efficiency', base: '%', form: '100*{Po}/({Po}+{Pl})' },
      { k: 'xm', sym: 'x for best η', name: 'Load for best efficiency', base: '%', form: '100*sqrt({Pi}/{Pc})' },
    ],
    check: pfOver1('pf'),
    note: 'Efficiency is highest where the copper loss equals the core loss.',
  },
];

const pfcorrection = [{
  id: 'capacitor', label: 'Capacitor', formula: 'Qc = P (tan θ₁ − tan θ₂), C = Qc ÷ (2πf V²)',
  vars: [
    { k: 'P', sym: 'P', name: 'Real power', cat: 'power', base: 'W', show: 'kW', start: '4' },
    { k: 'a', sym: 'pf₁', name: 'Power factor now (lagging)', start: '0.8' },
    { k: 'b', sym: 'pf₂', name: 'Power factor wanted', start: '0.95' },
    { ...V, start: '120' }, hz,
  ],
  outs: [
    { k: 't1', sym: 'θ₁', name: 'Angle now', base: '°', form: 'acos({a})' },
    { k: 't2', sym: 'θ₂', name: 'Angle wanted', base: '°', form: 'acos({b})' },
    { k: 'Qc', sym: 'Qc', name: 'Capacitor VARs', cat: 'reactive', base: 'VAR', show: 'kVAR', form: '{P}*(tan({t1})-tan({t2}))' },
    { k: 'C', sym: 'C', name: 'Capacitance', cat: 'capacitance', base: 'F', show: 'µF', form: '{Qc}/(2*pi*{f}*{V}^2)' },
  ],
  check: (v) => pfOver1('a', 'b')(v) || (v.b <= v.a ? 'The power factor wanted has to be higher than the one now.' : null),
  note: 'P doesn’t change, only Q. For a three-phase bank in Δ, use the total P and the line voltage: each of the three capacitors is a third of C.',
}];

const drop = (factor) => ({
  systems: true,
  vars: [
    { k: 'Vd', sym: 'Vd', name: 'Voltage drop', cat: 'voltage', base: 'V', start: '' },
    { k: 'r', sym: 'ρ', name: 'Resistivity', cat: 'resistivity', base: { si: 'Ω·mm²/m', en: 'Ω·cmil/ft' }, start: { si: '0.0172', en: '12.9' } },
    { k: 'I', sym: 'I', name: 'Current', cat: 'current', base: 'A', start: '24' },
    { k: 'L', sym: 'L', name: 'One-way length', cat: 'length', base: { si: 'm', en: 'ft' }, start: { si: '50', en: '160' } },
    { k: 'A', sym: 'A', name: 'Wire size', cat: 'conductor', base: { si: 'mm²', en: 'cmil' }, start: { si: '5.5', en: '10380' } },
  ],
  forms: { Vd: `${factor}*{r}*{I}*{L}/{A}`, A: `${factor}*{r}*{I}*{L}/{Vd}`, L: `{Vd}*{A}/(${factor}*{r}*{I})`, I: `{Vd}*{A}/(${factor}*{r}*{L})` },
  note: 'Copper is about 0.0172 Ω·mm²/m at 20 °C. Hot, at 75 °C, it’s about 0.0214, the 12.9 Ω·cmil/ft many problems use.',
});
const voltagedrop = [
  { id: 'single', label: 'Single-phase', formula: 'Vd = 2ρIL ÷ A', ...drop('2') },
  { id: 'three', label: 'Three-phase', formula: 'Vd = √3 ρIL ÷ A', ...drop('sqrt(3)') },
  {
    id: 'percent', label: 'Percent', formula: '% drop = Vd ÷ Vs',
    vars: [{ k: 'pc', sym: '% drop', name: 'Percent drop', base: '%', start: '' }, { k: 'Vd', sym: 'Vd', name: 'Voltage drop', cat: 'voltage', base: 'V', start: '6.9' }, { k: 'Vs', sym: 'Vs', name: 'Supply voltage', cat: 'voltage', base: 'V', start: '230' }],
    forms: { pc: '100*{Vd}/{Vs}', Vd: '{pc}/100*{Vs}', Vs: '100*{Vd}/{pc}' },
    note: 'The usual advice is 3% at most on a branch circuit, and 5% with its feeder.',
  },
];

const MVA = (k, sym, name, start) => ({ k, sym, name, cat: 'apparent', base: 'MVA', start });
const KV = (k, sym, name, start) => ({ k, sym, name, cat: 'voltage', base: 'kV', start });
const PU = (k, sym, name, start) => ({ k, sym, name, base: 'pu', start });
const perunit = [
  {
    id: 'change', label: 'Change of base', formula: 'Zn = Zo (Sn ÷ So) (Vo ÷ Vn)²',
    vars: [PU('Zn', 'Zn', 'Z on the new base', ''), PU('Zo', 'Zo', 'Z on the old base', '0.1'), MVA('So', 'So', 'Old base power', '100'), KV('Vo', 'Vo', 'Old base voltage', '230'), MVA('Sn', 'Sn', 'New base power', '50'), KV('Vn', 'Vn', 'New base voltage', '230')],
    forms: { Zn: '{Zo}*({Sn}/{So})*({Vo}/{Vn})^2', Zo: '{Zn}*({So}/{Sn})*({Vn}/{Vo})^2', Sn: '{Zn}*{So}/{Zo}*({Vn}/{Vo})^2', Vn: '{Vo}*sqrt({Zo}*{Sn}/({Zn}*{So}))' },
    note: 'A bigger new MVA makes the per-unit impedance bigger; a bigger new kV makes it smaller.',
  },
  {
    id: 'ohms', label: 'Per unit and ohms', formula: 'ZΩ = Zpu × kV² ÷ MVA',
    vars: [{ k: 'Zr', sym: 'ZΩ', name: 'In ohms', cat: 'resistance', base: 'Ω', start: '' }, PU('Zp', 'Zpu', 'In per unit', '0.1'), KV('V', 'V', 'Base voltage', '230'), MVA('S', 'S', 'Base power', '100')],
    forms: { Zr: '{Zp}*{V}^2/{S}', Zp: '{Zr}*{S}/{V}^2' },
  },
  {
    id: 'bases', label: 'Base values', formula: 'Zb = kV² ÷ MVA, Ib = MVA ÷ (√3 kV)',
    vars: [MVA('S', 'S', 'Base power', '100'), KV('V', 'V', 'Base voltage', '230')],
    outs: [
      { k: 'Zb', sym: 'Zb', name: 'Base impedance', cat: 'resistance', base: 'Ω', form: '{V}^2/{S}' },
      { k: 'Ib', sym: 'Ib', name: 'Base current', cat: 'current', base: 'kA', show: 'A', form: '{S}/(sqrt(3)*{V})' },
    ],
    note: 'Three-phase: the MVA of all three phases, and the line voltage.',
  },
];

const VL = { k: 'VL', sym: 'VL', name: 'Line voltage', cat: 'voltage', base: 'V', start: '480' };
const IL = { k: 'IL', sym: 'IL', name: 'Line current', cat: 'current', base: 'A', start: '100', any: true };
const PF = { k: 'pf', sym: 'pf', name: 'Power factor', start: '0.8', any: true };
const pfRange = ({ pf, IL: amps }) => (amps < 0 ? 'Current can’t be below zero.' : pf < 0 || pf > 1 ? 'Power factor runs from 0 to 1.' : null);
const phases = (id, label, formula, vph, iph) => ({
  id, label, formula, vars: [VL, IL, PF],
  outs: [
    { k: 'Vp', sym: 'Vph', name: 'Phase voltage', cat: 'voltage', base: 'V', form: vph },
    { k: 'Ip', sym: 'Iph', name: 'Phase current', cat: 'current', base: 'A', form: iph },
    { k: 'S', sym: 'S', name: 'Apparent power', cat: 'apparent', base: 'VA', show: 'kVA', form: 'sqrt(3)*{VL}*{IL}' },
    { k: 'P', sym: 'P', name: 'Real power', cat: 'power', base: 'W', show: 'kW', form: '{S}*{pf}' },
    { k: 'Q', sym: 'Q', name: 'Reactive power', cat: 'reactive', base: 'VAR', show: 'kVAR', form: '{S}*sqrt(1-{pf}^2)', any: true },
  ],
  check: pfRange,
});
const threephase = [
  phases('wye', 'Wye (Y)', 'Vph = VL ÷ √3, Iph = IL', '{VL}/sqrt(3)', '{IL}'),
  phases('delta', 'Delta (Δ)', 'Vph = VL, Iph = IL ÷ √3', '{VL}', '{IL}/sqrt(3)'),
  {
    id: 'power', label: 'Power', formula: 'P = √3 VL IL pf',
    vars: [{ k: 'P', sym: 'P', name: 'Real power', cat: 'power', base: 'W', show: 'kW', start: '' }, VL, IL, { ...PF, any: false }],
    forms: { P: 'sqrt(3)*{VL}*{IL}*{pf}', VL: '{P}/(sqrt(3)*{IL}*{pf})', IL: '{P}/(sqrt(3)*{VL}*{pf})', pf: '{P}/(sqrt(3)*{VL}*{IL})' },
    check: (v, find) => (find === 'pf' ? null : pfRange(v)),
    say: ({ pf }, find) => (find === 'pf' && pf > 1.000001 ? 'Above 1, which can’t be: check P against the volts and amps.' : null),
  },
];

export const ELECTRICAL = {
  perunit, threephase, rlc, resonance, motor, transformer, pfcorrection, voltagedrop };
