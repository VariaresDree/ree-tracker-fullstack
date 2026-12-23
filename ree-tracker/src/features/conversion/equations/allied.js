// Economics, thermodynamics, fluids and mechanics, as data for solve.js.
// tools.test.js holds each to a published example and to itself.
const temp = (k, sym, name, start) => ({ k, sym, name, cat: 'temperature', base: { si: 'K', en: '°R' }, show: { si: '°C', en: '°F' }, start });
const press = (k, sym, name, start, more) => ({ k, sym, name, cat: 'pressure', base: { si: 'kPa', en: 'lb/ft²' }, show: { si: 'kPa', en: 'psi' }, start, ...more });
const vol = (k, sym, name, start) => ({ k, sym, name, cat: 'volume', base: { si: 'm³', en: 'ft³' }, start });
const len = (k, sym, name, start, more) => ({ k, sym, name, cat: 'length', base: { si: 'm', en: 'ft' }, start, ...more });
const speed = (k, sym, name, start, more) => ({ k, sym, name, cat: 'speed', base: { si: 'm/s', en: 'ft/s' }, start, ...more });

// ---- Economics --------------------------------------------------------------
const money = (k, sym, name, start) => ({ k, sym, name, start });
const RATE = { k: 'i', sym: 'i', name: 'Interest each period', base: '%', start: '10' };
const PERIODS = { k: 'n', sym: 'n', name: 'Number of periods', start: '10' };
const G = '(1+{i}/100)';
const interest = [
  {
    id: 'compound', label: 'Compound', formula: 'F = P (1 + i)ⁿ',
    vars: [money('F', 'F', 'Future worth', ''), money('P', 'P', 'Present worth', '1000'), RATE, PERIODS],
    forms: { F: `{P}*${G}^{n}`, P: `{F}/${G}^{n}`, i: '100*(({F}/{P})^(1/{n})-1)', n: `ln({F}/{P})/ln${G}` },
    note: 'Keep i and n in the same period: 12% a year compounded monthly for 2 years is 1% for 24 months.',
  },
  {
    id: 'simple', label: 'Simple', formula: 'F = P (1 + i n)',
    vars: [money('F', 'F', 'Future worth', ''), money('P', 'P', 'Present worth', '1000'), RATE, PERIODS],
    forms: { F: '{P}*(1+{i}/100*{n})', P: '{F}/(1+{i}/100*{n})', i: '100*({F}/{P}-1)/{n}', n: '({F}/{P}-1)/({i}/100)' },
  },
  {
    id: 'effective', label: 'Effective rate', formula: 'ER = (1 + r ÷ m)ᵐ − 1',
    vars: [{ k: 'ER', sym: 'ER', name: 'Effective rate', base: '%', start: '' }, { k: 'r', sym: 'r', name: 'Nominal rate', base: '%', start: '12' }, { k: 'm', sym: 'm', name: 'Times compounded a year', start: '12' }],
    forms: { ER: '100*((1+{r}/100/{m})^{m}-1)', r: '100*{m}*((1+{ER}/100)^(1/{m})-1)' },
  },
];
const PAY = money('A', 'A', 'Each payment', '1000');
const annuity = [
  {
    id: 'present', label: 'Present worth', formula: 'P = A [1 − (1 + i)⁻ⁿ] ÷ i',
    vars: [money('P', 'P', 'Present worth', ''), PAY, RATE, PERIODS],
    forms: { P: `{A}*(1-${G}^(-{n}))/({i}/100)`, A: `{P}*({i}/100)/(1-${G}^(-{n}))`, n: `-ln(1-{P}*({i}/100)/{A})/ln${G}` },
    none: 'Each payment only covers the interest, or less, so the loan would never be paid off.',
    note: 'The first payment comes at the end of the first period (an ordinary annuity).',
  },
  {
    id: 'future', label: 'Future worth', formula: 'F = A [(1 + i)ⁿ − 1] ÷ i',
    vars: [money('F', 'F', 'Future worth', ''), PAY, RATE, PERIODS],
    forms: { F: `{A}*(${G}^{n}-1)/({i}/100)`, A: `{F}*({i}/100)/(${G}^{n}-1)`, n: `ln({F}*({i}/100)/{A}+1)/ln${G}` },
  },
  {
    id: 'factors', label: 'Table factors', formula: 'The six factors of an interest table, for i and n',
    vars: [RATE, PERIODS],
    outs: [
      { k: 'FP', sym: 'F/P', name: 'F/P', form: `${G}^{n}` },
      { k: 'PF', sym: 'P/F', name: 'P/F', form: `1/${G}^{n}` },
      { k: 'FA', sym: 'F/A', name: 'F/A', form: `(${G}^{n}-1)/({i}/100)` },
      { k: 'AF', sym: 'A/F', name: 'A/F', form: `({i}/100)/(${G}^{n}-1)` },
      { k: 'PA', sym: 'P/A', name: 'P/A', form: `(${G}^{n}-1)/({i}/100*${G}^{n})` },
      { k: 'AP', sym: 'A/P', name: 'A/P', form: `{i}/100*${G}^{n}/(${G}^{n}-1)` },
    ],
    note: 'Read F/P as “F given P”: multiply the P you have by it to get F.',
  },
];

// ---- Gases ------------------------------------------------------------------
const ABSOLUTE = 'Pressures are absolute: add 1 atm to a gauge reading. Temperatures are worked in kelvin or rankine.';
const gas = [
  {
    id: 'law', label: 'One state', formula: 'PV = mRT', systems: true, first: 'P',
    vars: [
      press('P', 'P', 'Pressure', ''), vol('V', 'V', 'Volume', { si: '1', en: '13.35' }),
      { k: 'm', sym: 'm', name: 'Mass', cat: 'mass', base: { si: 'kg', en: 'lb' }, start: '1' },
      { k: 'R', sym: 'R', name: 'Gas constant', cat: 'specificheat', base: { si: 'kJ/(kg·K)', en: 'ft·lbf/(lb·°R)' }, start: { si: '0.287', en: '53.35' } },
      temp('T', 'T', 'Temperature', { si: '27', en: '70' }),
    ],
    forms: { P: '{m}*{R}*{T}/{V}', V: '{m}*{R}*{T}/{P}', m: '{P}*{V}/({R}*{T})', R: '{P}*{V}/({m}*{T})', T: '{P}*{V}/({m}*{R})' },
    note: `R here is for air. For another gas, R is 8.314 ÷ its molar mass in SI, or 1545 ÷ its molar mass in English units. ${ABSOLUTE}`,
  },
  {
    id: 'states', label: 'Two states', formula: 'P₁V₁ ÷ T₁ = P₂V₂ ÷ T₂', systems: true, first: 'P2',
    vars: [
      press('P1', 'P₁', 'First pressure', { si: '310', en: '45' }), vol('V1', 'V₁', 'First volume', '1'), temp('T1', 'T₁', 'First temperature', { si: '25', en: '77' }),
      press('P2', 'P₂', 'Second pressure', ''), vol('V2', 'V₂', 'Second volume', '1'), temp('T2', 'T₂', 'Second temperature', { si: '50', en: '122' }),
    ],
    forms: {
      P1: '{P2}*{V2}*{T1}/({T2}*{V1})', V1: '{P2}*{V2}*{T1}/({T2}*{P1})', T1: '{P1}*{V1}*{T2}/({P2}*{V2})',
      P2: '{P1}*{V1}*{T2}/({T1}*{V2})', V2: '{P1}*{V1}*{T2}/({T1}*{P2})', T2: '{P2}*{V2}*{T1}/({P1}*{V1})',
    },
    note: `Give V₁ and V₂ the same number for a rigid tank. ${ABSOLUTE}`,
  },
];
const WORK = { any: true, k: 'W', sym: 'W', name: 'Work done by the gas', cat: 'energy', base: { si: 'kJ', en: 'ft·lbf' } };
const workSign = ({ W }) => (Math.abs(W) < 1e-9 ? 'No work: the volume doesn’t change.' : W < 0 ? 'Below zero: work is done on the gas, as it’s squeezed.' : 'Above zero: the gas does the work, as it expands.');
const P1 = press('P1', 'P₁', 'First pressure', { si: '100', en: '14.7' });
const V1 = vol('V1', 'V₁', 'First volume', { si: '0.4', en: '10' });
const V2 = vol('V2', 'V₂', 'Second volume', { si: '0.1', en: '2.5' });
const gasprocess = [
  {
    id: 'polytropic', label: 'PVⁿ constant', formula: 'P₁V₁ⁿ = P₂V₂ⁿ, W = (P₁V₁ − P₂V₂) ÷ (n − 1)', systems: true,
    vars: [P1, V1, temp('T1', 'T₁', 'First temperature', { si: '25', en: '77' }), V2, { k: 'n', sym: 'n', name: 'Exponent', start: '1.4' }],
    outs: [
      { ...press('P2', 'P₂', 'Second pressure'), form: '{P1}*({V1}/{V2})^{n}' },
      { ...temp('T2', 'T₂', 'Second temperature'), form: '{T1}*({V1}/{V2})^({n}-1)' },
      { ...WORK, form: '({P1}*{V1}-{P2}*{V2})/({n}-1)' },
    ],
    check: ({ n }) => (n === 1 ? 'With n = 1 the temperature stays put: use Constant temperature.' : null),
    say: workSign,
    note: `With n = k this is the reversible adiabatic (isentropic) process: k is 1.4 for air. ${ABSOLUTE}`,
  },
  {
    id: 'isothermal', label: 'Constant temperature', formula: 'P₁V₁ = P₂V₂, W = P₁V₁ ln(V₂ ÷ V₁)', systems: true,
    vars: [P1, V1, V2],
    outs: [{ ...press('P2', 'P₂', 'Second pressure'), form: '{P1}*{V1}/{V2}' }, { ...WORK, form: '{P1}*{V1}*ln({V2}/{V1})' }],
    say: workSign, note: ABSOLUTE,
  },
  {
    id: 'isobaric', label: 'Constant pressure', formula: 'V₁ ÷ T₁ = V₂ ÷ T₂, W = P (V₂ − V₁)', systems: true,
    vars: [{ ...P1, sym: 'P', name: 'Pressure' }, V1, temp('T1', 'T₁', 'First temperature', { si: '25', en: '77' }), { ...V2, start: { si: '0.6', en: '15' } }],
    outs: [{ ...temp('T2', 'T₂', 'Second temperature'), form: '{T1}*{V2}/{V1}' }, { ...WORK, form: '{P1}*({V2}-{V1})' }],
    say: workSign, note: ABSOLUTE,
  },
];

// ---- Fluids -----------------------------------------------------------------
const withG = (form) => ({ si: form.replaceAll('@', '9.81'), en: form.replaceAll('@', '32.2') });
const bernoulli = [{
  id: 'energy', label: 'Energy', formula: 'P₁ ÷ γ + v₁² ÷ 2g + z₁ = P₂ ÷ γ + v₂² ÷ 2g + z₂ + hL', systems: true, first: 'v2',
  vars: [
    press('P1', 'P₁', 'Pressure at 1', { si: '200', en: '30' }, { any: true }), press('P2', 'P₂', 'Pressure at 2', { si: '150', en: '22' }, { any: true }),
    speed('v1', 'v₁', 'Speed at 1', { si: '2', en: '6' }, { any: true }), speed('v2', 'v₂', 'Speed at 2', '', { any: true }),
    len('z1', 'z₁', 'Height at 1', '0', { any: true }), len('z2', 'z₂', 'Height at 2', { si: '3', en: '10' }, { any: true }),
    len('hL', 'hL', 'Head lost between', { si: '1', en: '3' }, { any: true }),
    { k: 'w', sym: 'γ', name: 'Specific weight', cat: 'specweight', base: { si: 'kN/m³', en: 'lbf/ft³' }, start: { si: '9.81', en: '62.4' } },
  ],
  forms: {
    P1: withG('{P2}+{w}*(({v2}^2-{v1}^2)/(2*@)+{z2}-{z1}+{hL})'),
    P2: withG('{P1}+{w}*(({v1}^2-{v2}^2)/(2*@)+{z1}-{z2}-{hL})'),
    v1: withG('sqrt({v2}^2+2*@*(({P2}-{P1})/{w}+{z2}-{z1}+{hL}))'),
    v2: withG('sqrt({v1}^2+2*@*(({P1}-{P2})/{w}+{z1}-{z2}-{hL}))'),
    z1: withG('{z2}+{hL}+({P2}-{P1})/{w}+({v2}^2-{v1}^2)/(2*@)'),
    z2: withG('{z1}-{hL}+({P1}-{P2})/{w}+({v1}^2-{v2}^2)/(2*@)'),
    hL: withG('({P1}-{P2})/{w}+({v1}^2-{v2}^2)/(2*@)+{z1}-{z2}'),
  },
  say: ({ hL }) => (hL < 0 ? 'Head lost below zero means energy is added on the way, as a pump does.' : null),
  none: 'There isn’t enough energy for that flow. Check the pressures, the heights and the head lost.',
  note: 'An open surface is P = 0 (gauge), and a big tank’s surface is v = 0. γ here is for water.',
}];
const DIAMETER = len('D', 'D', 'Pipe diameter', { si: '100', en: '4' }, { show: { si: 'mm', en: 'in' } });
const pipeflow = [
  {
    id: 'flow', label: 'Flow', formula: 'Q = A v = π D² v ÷ 4', systems: true,
    vars: [{ k: 'Q', sym: 'Q', name: 'Flow', cat: 'flow', base: { si: 'm³/s', en: 'cfs' }, show: { si: 'L/s', en: 'gpm' }, start: '' }, DIAMETER, speed('v', 'v', 'Average speed', { si: '2', en: '6' })],
    forms: { Q: 'pi*{D}^2*{v}/4', D: 'sqrt(4*{Q}/(pi*{v}))', v: '4*{Q}/(pi*{D}^2)' },
  },
  {
    id: 'reynolds', label: 'Reynolds number', formula: 'Re = v D ÷ ν', systems: true,
    vars: [{ k: 'Re', sym: 'Re', name: 'Reynolds number', start: '' }, speed('v', 'v', 'Average speed', { si: '2', en: '6' }), DIAMETER, { k: 'nu', sym: 'ν', name: 'Kinematic viscosity', cat: 'kinvisc', base: { si: 'm²/s', en: 'ft²/s' }, show: { si: 'cSt', en: 'ft²/s' }, start: { si: '1', en: '1.08e-5' } }],
    forms: { Re: '{v}*{D}/{nu}', v: '{Re}*{nu}/{D}', D: '{Re}*{nu}/{v}', nu: '{v}*{D}/{Re}' },
    say: ({ Re }) => (Re < 2000 ? 'Laminar: below 2000, so f = 64 ÷ Re.' : Re <= 4000 ? 'In between: from 2000 to 4000 it can go either way.' : 'Turbulent: above 4000, so f comes from the Moody chart.'),
    note: 'Water at 20 °C is close to 1 cSt.',
  },
  {
    id: 'headloss', label: 'Head loss', formula: 'hf = f (L ÷ D) (v² ÷ 2g)', systems: true,
    vars: [len('h', 'hf', 'Head lost to friction', ''), { k: 'f', sym: 'f', name: 'Friction factor', start: '0.02' }, len('L', 'L', 'Pipe length', { si: '100', en: '300' }), DIAMETER, speed('v', 'v', 'Average speed', { si: '2', en: '6' })],
    forms: {
      h: withG('{f}*{L}*{v}^2/(2*@*{D})'), f: withG('2*@*{D}*{h}/({L}*{v}^2)'), L: withG('2*@*{D}*{h}/({f}*{v}^2)'),
      D: withG('{f}*{L}*{v}^2/(2*@*{h})'), v: withG('sqrt(2*@*{D}*{h}/({f}*{L}))'),
    },
    note: 'This is the Darcy–Weisbach formula. Some books use the Fanning factor, a quarter of this f.',
  },
];

// ---- Strength of materials --------------------------------------------------
const load = (start) => ({ k: 'P', sym: 'P', name: 'Load', cat: 'force', base: { si: 'N', en: 'lbf' }, show: { si: 'kN', en: 'lbf' }, start });
const AREA = { k: 'A', sym: 'A', name: 'Area', cat: 'area', base: { si: 'mm²', en: 'in²' }, start: { si: '500', en: '2' } };
const STRESS = { k: 's', sym: 'σ', name: 'Stress', cat: 'pressure', base: { si: 'MPa', en: 'psi' } };
const MODULUS = { k: 'E', sym: 'E', name: 'Modulus of elasticity', cat: 'pressure', base: { si: 'MPa', en: 'psi' }, show: { si: 'GPa', en: 'ksi' }, start: { si: '200', en: '29000' } };
const small = (k, sym, name, start) => ({ k, sym, name, cat: 'length', base: { si: 'mm', en: 'in' }, start });
const LONG = { ...small('L', 'L', 'Length', { si: '2', en: '6' }), show: { si: 'm', en: 'ft' } };
const STRAIN = { k: 'e', sym: 'ε', name: 'Strain' };
const ALPHA = { k: 'a', sym: 'α', name: 'Expansion coefficient', base: { si: 'per °C', en: 'per °F' }, start: { si: '11.7e-6', en: '6.5e-6' }, across: { en: (x) => x / 1.8, si: (x) => x * 1.8 } };
const WARMING = { k: 'dT', sym: 'ΔT', name: 'Temperature change', cat: 'tempdiff', base: { si: 'Δ°C', en: 'Δ°F' }, start: { si: '40', en: '72' }, any: true };
const STEEL = 'E and α here are for steel.';
const stress = [
  { id: 'normal', label: 'Stress', formula: 'σ = P ÷ A', systems: true, vars: [{ ...STRESS, start: '' }, load({ si: '50', en: '10000' }), AREA], forms: { s: '{P}/{A}', P: '{s}*{A}', A: '{P}/{s}' } },
  { id: 'strain', label: 'Strain', formula: 'ε = δ ÷ L', systems: true, vars: [{ ...STRAIN, start: '' }, small('d', 'δ', 'Stretch', { si: '1', en: '0.04' }), LONG], forms: { e: '{d}/{L}', d: '{e}*{L}', L: '{d}/{e}' } },
  { id: 'hooke', label: 'Hooke’s law', formula: 'σ = E ε', systems: true, vars: [{ ...STRESS, start: '' }, MODULUS, { ...STRAIN, start: '0.0005' }], forms: { s: '{E}*{e}', E: '{s}/{e}', e: '{s}/{E}' }, note: 'Good up to the proportional limit. E here is for steel.' },
  { id: 'stretch', label: 'Stretch under load', formula: 'δ = P L ÷ (A E)', systems: true, vars: [small('d', 'δ', 'Stretch', ''), load({ si: '50', en: '10000' }), LONG, AREA, MODULUS], forms: { d: '{P}*{L}/({A}*{E})', P: '{d}*{A}*{E}/{L}', L: '{d}*{A}*{E}/{P}', A: '{P}*{L}/({d}*{E})', E: '{P}*{L}/({A}*{d})' }, note: 'E here is for steel.' },
  { id: 'expand', label: 'Heat, free to grow', formula: 'δ = α L ΔT', systems: true, vars: [{ ...small('d', 'δ', 'Growth', ''), any: true }, ALPHA, LONG, WARMING], forms: { d: '{a}*{L}*{dT}', a: '{d}/({L}*{dT})', L: '{d}/({a}*{dT})', dT: '{d}/({a}*{L})' }, note: 'α here is for steel.' },
  { id: 'heat', label: 'Heat, held still', formula: 'σ = E α ΔT', systems: true, vars: [{ ...STRESS, start: '', any: true }, MODULUS, ALPHA, WARMING], forms: { s: '{E}*{a}*{dT}', E: '{s}/({a}*{dT})', a: '{s}/({E}*{dT})', dT: '{s}/({E}*{a})' }, note: `Held at both ends, warming squeezes the bar and cooling pulls it. ${STEEL}` },
  {
    id: 'shaft', label: 'Solid shaft', formula: 'τ = 16T ÷ (πd³)', systems: true,
    vars: [{ k: 't', sym: 'τ', name: 'Largest shear stress', cat: 'pressure', base: { si: 'MPa', en: 'psi' }, start: '' }, { k: 'T', sym: 'T', name: 'Torque', cat: 'torque', base: { si: 'N·m', en: 'lb·in' }, show: { si: 'N·m', en: 'lb·ft' }, start: { si: '1000', en: '700' } }, small('d', 'd', 'Diameter', { si: '50', en: '2' })],
    forms: { t: { si: '16*1000*{T}/(pi*{d}^3)', en: '16*{T}/(pi*{d}^3)' }, T: { si: 'pi*{d}^3*{t}/(16*1000)', en: 'pi*{d}^3*{t}/16' }, d: { si: '(16*1000*{T}/(pi*{t}))^(1/3)', en: '(16*{T}/(pi*{t}))^(1/3)' } },
    note: 'In SI the 1000 turns N·m into N·mm, to go with millimetres.',
  },
];

// Newtons and metres throughout would give moduli in the hundreds of billions, so SI is worked in kN and kPa.
const BEAM_LOAD = { k: 'P', sym: 'P', name: 'Load', cat: 'force', base: { si: 'kN', en: 'lbf' }, start: { si: '10', en: '2000' } };
const KN_PER_M = 68.52177; // 1 kN/m in lbf/ft
const SPREAD = { k: 'w', sym: 'w', name: 'Load on each length', base: { si: 'kN/m', en: 'lbf/ft' }, start: { si: '10', en: '600' }, across: { en: (x) => x * KN_PER_M, si: (x) => x / KN_PER_M } };
const SPAN = { k: 'L', sym: 'L', name: 'Length', cat: 'length', base: { si: 'm', en: 'in' }, show: { si: 'm', en: 'ft' }, start: { si: '4', en: '12' } };
const STIFF = [
  { k: 'E', sym: 'E', name: 'Modulus of elasticity', cat: 'pressure', base: { si: 'kPa', en: 'psi' }, show: { si: 'GPa', en: 'ksi' }, start: { si: '200', en: '29000' } },
  { k: 'I', sym: 'I', name: 'Moment of inertia', cat: 'inertia', base: { si: 'm⁴', en: 'in⁴' }, show: { si: 'cm⁴', en: 'in⁴' }, start: { si: '5000', en: '50' } },
];
const beamOuts = (v, m, d) => [
  { k: 'V', sym: 'V', name: 'Largest shear', cat: 'force', base: { si: 'kN', en: 'lbf' }, form: v },
  { k: 'M', sym: 'M', name: 'Largest moment', cat: 'torque', base: { si: 'kN·m', en: 'lb·in' }, show: { si: 'kN·m', en: 'lb·ft' }, form: m },
  { k: 'd', sym: 'δ', name: 'Largest deflection', cat: 'length', base: { si: 'm', en: 'in' }, show: { si: 'mm', en: 'in' }, form: d },
];
// A spread load is per foot in English units, and the rest is in inches.
const spread = (form) => ({ si: form, en: form.replaceAll('{w}', '({w}/12)') });
const beam = [
  { id: 'midpoint', label: 'Two supports, load in the middle', formula: 'V = P ÷ 2, M = PL ÷ 4, δ = PL³ ÷ (48EI)', systems: true, vars: [BEAM_LOAD, SPAN, ...STIFF], outs: beamOuts('{P}/2', '{P}*{L}/4', '{P}*{L}^3/(48*{E}*{I})'), say: () => 'The moment and the deflection are largest in the middle.' },
  { id: 'uniform', label: 'Two supports, load spread evenly', formula: 'V = wL ÷ 2, M = wL² ÷ 8, δ = 5wL⁴ ÷ (384EI)', systems: true, vars: [SPREAD, SPAN, ...STIFF], outs: beamOuts(spread('{w}*{L}/2'), spread('{w}*{L}^2/8'), spread('5*{w}*{L}^4/(384*{E}*{I})')), say: () => 'The moment and the deflection are largest in the middle.' },
  { id: 'tip', label: 'Cantilever, load at the end', formula: 'V = P, M = PL, δ = PL³ ÷ (3EI)', systems: true, vars: [BEAM_LOAD, SPAN, ...STIFF], outs: beamOuts('{P}', '{P}*{L}', '{P}*{L}^3/(3*{E}*{I})'), say: () => 'The moment is largest at the wall, the deflection at the free end.' },
  { id: 'shelf', label: 'Cantilever, load spread evenly', formula: 'V = wL, M = wL² ÷ 2, δ = wL⁴ ÷ (8EI)', systems: true, vars: [SPREAD, SPAN, ...STIFF], outs: beamOuts(spread('{w}*{L}'), spread('{w}*{L}^2/2'), spread('{w}*{L}^4/(8*{E}*{I})')), say: () => 'The moment is largest at the wall, the deflection at the free end.' },
];

export const ALLIED = { interest, annuity, gas, gasprocess, bernoulli, pipeflow, stress, beam };
