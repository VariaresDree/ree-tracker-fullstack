import { describe, it, expect } from 'vitest';

// Repeated questions (2026-12-26): whether two stems with the same choices and key are the same question.
const { form, readStem, sameQuestion, sameAsked, twoAnswers, wordsApart, findRepeats, sameSums } = require('../src/engine/repeats');
const kind = (a, b) => sameQuestion(readStem(a), readStem(b));

describe('a choice, however its math is typed', () => {
    const alike = (...all) => expect(new Set(all.map(form)).size, all.join(' ~ ')).toBe(1);
    it('reads a unit, a power, a root and a symbol the same in LaTeX and in plain signs', () => {
        alike('133.55 m/s', String.raw`$133.55\ \text{m/s}$`, String.raw`133.55\,\mathrm{m/s}`);
        alike('16°16′', String.raw`$16^\circ 16′$`, String.raw`$16^{\circ}16′$`);
        alike('3n² − 3n + 1', '$3n^2 - 3n + 1$', '$3n^{2} - 3n + 1$');
        alike('√5', String.raw`$\sqrt{5}$`);
        alike('2π × 10⁻³ N', String.raw`$2\pi \times 10^{-3}$ N`);
        alike('1 µH/m', '1 μH/m');
        alike('1254 A', '1,254 A', '$1{,}254$ A');
        alike('₱20 or $20', String.raw`₱20 or \$20`);
    });
    it('keeps apart what a brace or a comma tells apart', () => {
        const apart = (a, b) => expect(form(a), `${a} ~ ${b}`).not.toBe(form(b));
        apart(String.raw`$\sqrt{x + 1}$`, String.raw`$\sqrt{x} + 1$`);
        apart(String.raw`$\sqrt{5x}$`, String.raw`$\sqrt{5} x$`);
        apart(String.raw`$e^{2x}$`, String.raw`$e^{2} x$`);
        apart('{2} ∈ A', '2 ∈ A');
        apart(String.raw`$\frac{1}{2x}$`, String.raw`$\frac{1}{2}x$`);
        apart('(1, 250)', '(1250)');
        apart('1,25', '125');
        // The decimal point used to be dropped with the full stops.
        apart('28.28 mA', '282.8 mA');
        apart('3,351 A', '3.351 A');
        expect(form('3.5 cu. ft.')).toBe(form('3.5 cu ft'));
    });
});

describe('sameQuestion', () => {
    it('sees past typing: LaTeX, spacing, dashes and closing punctuation', () => {
        expect(kind('What is x² − 1 at x = 2?', 'What is $x^2 - 1$ at $x = 2$')).toBe('exact');
    });
    it('takes the same words in the same order as the same question', () => {
        expect(kind('What decimal number is equivalent to binary number 1101?', 'Find the decimal number that is equivalent to the binary numbers 1101.')).toBe('exact');
    });
    it('wants a look when the order or a sign differs', () => {
        expect(kind('Evaluate $\\int_{-3}^{1} |x|\\,dx$', 'Evaluate $\\int_{-1}^{3} |x|\\,dx$')).toBe('alike');
        expect(kind('Which region satisfies x < 5 and y > 2?', 'Which region satisfies x > 5 and y < 2?')).toBe('alike');
    });
    // 2026-12-28: 300 of the 958 reworded pairs, every one the same question.
    it('takes the same words in order as the same question when one copy leaves out a word or two', () => {
        expect(kind('What is the length of the latus rectum of the hyperbola 9x² − 4y² = 36?', 'Find the length of the latus rectum of 9x² − 4y² = 36.')).toBe('exact');
        // Two extra words in a short stem, a letter, or a sign that moved: worth a look.
        expect(kind('What voltage appears across the load B of the circuit shown here?', 'What voltage appears across the load of the circuit shown here?')).toBe('alike');
        expect(kind('Find the line of slope -3 and intercept 2 on the axis.', 'Find the line of slope 3 and intercept -2 on the axis.')).toBe('alike');
    });
    it('reads units however they are typed', () => {
        expect(kind('What current does a $10\\text{-ohm}$ resistor take?', 'What current does a 10-Ω resistor take?')).toBe('exact');
        expect(kind('Find the sine of an angle of $30^\\circ$', 'Find the sine of an angle of 30 degrees')).toBe('exact');
        expect(kind('What load gives 75% of the efficiency in 2 hrs?', 'What load gives 75 percent of the efficiency in 2 hours?')).toBe('exact');
        expect(kind('Find y when $y = \\frac{12}{5}$ of the sum.', 'Find y when y = 12/5 of the sum.')).toBe('exact');
    });
    it('sees the same question reworded', () => {
        expect(kind('What is the resonant frequency of the series RLC circuit?', 'What is the resonant frequency of a series RLC circuit in Hz?')).toBe('exact');
        expect(kind('What is the resonant frequency of the series RLC circuit?', 'A series RLC circuit is given. What is its resonant frequency?')).toBe('alike');
    });
    it('keeps apart a changed number, a changed sign and a turned word', () => {
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = 6 from the origin.')).toBeNull();
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = -5 from the origin.')).toBeNull();
        expect(kind('Which of these is a property of an ideal gas?', 'Which of these is not a property of an ideal gas?')).toBeNull();
    });
});

// 2026-12-27: papers give one question other wrong choices, and the import took it as new.
describe('sameAsked', () => {
    const same = (text, answer, text2 = text, answer2 = answer) => sameAsked({ text, answer }, { text: text2, answer: answer2 });
    it('takes the same text and key, typing aside', () => {
        expect(same('If y = √(3 − 2x), what is y′?', '−1/√(3 − 2x)')).toBe(true);
        expect(same('The candela is the unit of', 'luminous intensity', 'The candela is the unit of:', 'Luminous intensity')).toBe(true);
    });
    it('keeps apart another key or another number', () => {
        expect(same('What is the value of 3²?', '9', 'What is the value of 3²?', '6')).toBe(false);
        expect(same('What is the value of 3²?', '9', 'What is the value of 3³?', '9')).toBe(false);
    });
    it('needs the choices when the key points at them or the text asks nothing without them', () => {
        for (const key of ['All of the above', 'any of these', 'Both A and B', 'None of the choices', 'B']) expect(same('To raise the power sent over a line,', key)).toBe(false);
        expect(same('Which of the following statements is FALSE?', 'Tin is soluble in copper')).toBe(false);
    });
});

// 2026-12-28: a copy with another key was never found, so one of the two taught a wrong answer.
describe('twoAnswers', () => {
    const cards = ['1/5', '1/10', '1/20', '1/2'];
    const q = (text, answer, options = cards) => ({ text, answer, options });
    const two = (text, text2, a = '1/20', b = '1/10') => twoAnswers(q(text, a), q(text2, b));
    it('sees one question with two keys, typing and a left-out word aside', () => {
        expect(two('A cylinder is “thin-walled” if its wall is less than what part of its diameter?', 'A cylinder is "thin-walled" if its wall is less than what part of its diameter')).toBe(true);
        expect(two('A cylinder is a thin-walled cylinder if its wall is less than what part of its diameter?', 'A cylinder is thin-walled if its wall is less than what part of its diameter?')).toBe(true);
    });
    it('reads a unit typed onto its number', () => {
        expect(two('A 5lbs monkey climbs a 20 ft rope to the top. What work has it done?', 'A 5 lb monkey climbs a 20 ft hanging rope to the top. What work has it done?')).toBe(true);
    });
    it('needs each key among the choices of the other', () => {
        const text = 'What part of the diameter is the wall?';
        expect(twoAnswers(q(text, '1/20'), q(text, '1/20'))).toBe(false);
        expect(twoAnswers(q(text, '1/20'), q(text, '0.1', ['0.1', '1/20']))).toBe(false);
        expect(twoAnswers(q(text, '1/20'), q(text, '$1/10$.', ['$1/10$.', '1/20', '7']))).toBe(true);
    });
    it('leaves alone a key that points at other choices', () => {
        const text = 'Which of these wears a bearing out?';
        const [a, b] = [q(text, 'dirt', ['dirt', 'rust', 'heat', 'All of these']), q(text, 'All of these', ['dirt', 'load', 'age', 'All of these'])];
        expect(twoAnswers(a, b)).toBe(false);
        expect(twoAnswers(a, { ...b, options: a.options })).toBe(true);
    });
    it('keeps apart another load, sign, order, number or turn', () => {
        expect(two('Loads A and B are fed from one end of the line. What is the voltage at load A?', 'Loads A and B are fed from one end of the line. What is the voltage at load B?')).toBe(false);
        expect(two('What is the principal value of $j^{-j}$?', 'What is the principal value of $j^{j}$?')).toBe(false);
        expect(two('Find the asymptotes of $x^2/16 - y^2/9 = 1$', 'Find the asymptotes of $y^2/16 - x^2/9 = 1$')).toBe(false);
        expect(two('Find the line with slope $3$ and y-intercept $-2$.', 'Find the line with slope $-3$ and $y$-intercept $2$.')).toBe(false);
        expect(two('Find the area of a circle of radius 3', 'Find the area of a circle of radius 4')).toBe(false);
        expect(two('A GTO thyristor is turned on by what pulse applied to its gate?', 'A GTO thyristor is turned off by what pulse applied to its gate?')).toBe(false);
        expect(two('A truss of coplanar members is called what?', 'A truss of non-coplanar members is called what?')).toBe(false);
        expect(two('Find $A \\times (B \\times C)$ for the vectors given.', 'Find $(A \\times B) \\times C$ for the vectors given.')).toBe(false);
        expect(two('What is the unit of force?', 'What is the unit of electromotive force?')).toBe(false);
    });
});

// Papers give one problem other wrong choices and other words, so neither was compared (2026-12-31): 791 groups on the live bank.
describe('sameSums', () => {
    const q = (text, answer) => ({ text, answer });
    it('takes three equal numbers and the key for the same problem, however it is worded', () => {
        const pump = q('A pump lifts 200 L/s of water through 15 m at an efficiency of 80%. What power does it take?', '36.8 kW');
        expect(sameSums(pump, q('A pump lifts $200\\ \\text{L/s}$ of water through $15\\ \\text{m}$ at an efficiency of $80\\%$. What power does it take?', '$36.8\\ \\text{kW}$'))).toBe('exact');
        expect(sameSums(pump, q('What is the power taken by a pump that is 80% efficient and lifts 200 L/s of water by 15 m?', '36.8 kW'))).toBe('alike');
    });
    it('is not another key, another number or sign, too few numbers, other words, or a key that points at the choices', () => {
        const a = q('Loads of 50 A, 75 A and 100 A hang on a 6000 V line. What is the voltage at the end?', '5955 V');
        expect(sameSums(a, { ...a, answer: '5945 V' })).toBeNull();
        expect(sameSums(a, { ...a, text: a.text.replace('75', '85') })).toBeNull();
        expect(sameSums(q('Solve x + 2 = 5, y - 3 = 1', '4'), q('Solve x - 2 = 5, y - 3 = 1', '4'))).toBeNull();
        expect(sameSums(q('A coil of 5 ohms takes 10 A from a dc source. Find its voltage.', '50 V'), q('A resistor of 5 ohms takes a current of 10 A. What is the voltage?', '50 V'))).toBeNull();
        expect(sameSums(a, q('A tank 50 m wide and 75 m long holds 100 kg of salt in 6000 L of brine. How much is left after an hour?', '5955 V'))).toBeNull();
        expect(sameSums({ ...a, answer: 'None of these' }, { ...a, answer: 'None of these' })).toBeNull();
    });
});

describe('wordsApart', () => {
    it('names the words only one of them has', () => {
        expect(wordsApart('A coil is one meter wide. Find its flux.', 'A coil is one metre long. Find its flux.')).toEqual({ stays: ['wide'], goes: ['long'] });
    });
});

describe('findRepeats', () => {
    it('points each spare at the first copy, the exact one before a reworded one', () => {
        const rows = [
            { id: 'a', text: 'What is the formula for aluminum nitride?' },
            { id: 'b', text: 'For aluminum nitride, what is the formula?' },
            { id: 'c', text: 'What is the formula for aluminum nitride' },
            { id: 'd', text: 'What gas is given off?' },
        ];
        expect(findRepeats(rows)).toEqual([{ id: 'b', keep: 'a', kind: 'alike' }, { id: 'c', keep: 'a', kind: 'exact' }]);
    });
});
