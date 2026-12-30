import { describe, it, expect } from 'vitest';

const { normMath, answerLine, containsMath, explanationNamesOther, explanationDoubts, duplicateOptions, learnersChoseOther, findIssues, needsContext } = require('../src/engine/keyCheck');

// Real questions from the live bank, 2026-11-16 (ids shortened). The first two
// had wrong keys; the rest only spell the same answer another way.
const q = (answer, options, line) => ({ answer, options, fixedExplanation: `**Key idea:** …\n\n**Answer:** ${line}\n\n**Why the others are wrong:** …` });

describe('normMath', () => {
    it('spells fractions, roots, bars and units one way', () => {
        expect(normMath('$\\frac{8}{3}$ units')).toBe(normMath('8/3 units'));
        expect(normMath('$-\\frac{2\\pi l}{\\sqrt{3}}$.')).toBe(normMath('$-2\\pi l / \\sqrt{3}$'));
        expect(normMath('$\\frac12(e-1)$')).toBe(normMath('$\\frac{1}{2}(e - 1)$'));
        expect(normMath('$\\frac{\\sqrt5+\\sqrt2}{3}$')).toBe(normMath('$\\frac{\\sqrt{5} + \\sqrt{2}}{3}$'));
        expect(normMath('$F=\\bar{C}$')).toBe(normMath('$F = \\overline{C}$'));
        expect(normMath('$2x\\cdot7^{x^2}\\ln7$')).toBe(normMath('$2x \\cdot 7^{x^2} \\ln(7)$'));
        expect(normMath('$120^\\circ$')).toBe(normMath('$120^{\\circ}$'));
        expect(normMath('$0.3\\ \\text{H}$')).toBe(normMath('0.3 H'));
    });

    it('takes the answer line from "**Answer:**"', () => {
        expect(answerLine('a\n**Answer:** $24V$.\nmore')).toBe('$24V$.');
        expect(answerLine('no answer line here')).toBeNull();
    });

    it("doesn't find a number inside a longer one", () => {
        expect(containsMath('13', '3')).toBe(false);
        expect(containsMath('x=3,y', '3')).toBe(true);
        expect(containsMath('0.953h', '0.95')).toBe(false);
        expect(containsMath('is8km.', '8km')).toBe(true);
    });
});

describe('explanationNamesOther', () => {
    it('catches an explanation that works out another option (two live EE keys)', () => {
        expect(explanationNamesOther(q('0.853 H', ['0.853 H', '0.700 H', '0.953 H', '0.600 H'], 'The total inductance is $0.953\\ \\text{H}$.'))).toBe('0.953 H');
        expect(explanationNamesOther(q('0.1 H', ['0.1 H', '0.2 H', '0.3 H', '0.4 H'], 'The mutual inductance is $0.3\\ \\text{H}$.'))).toBe('0.3 H');
        expect(explanationNamesOther(q('5 km', ['5 km', '8 km', '10 km', '12 km'], '$8\\ \\text{km}$, matching the 8 km option.'))).toBe('8 km');
    });

    it('stays quiet when the line gives the key in another spelling (live false alarms)', () => {
        const same = [
            q('$-2\\pi l / \\sqrt{3}$', ['$-2\\pi l$', '$2\\pi l$', '$-2\\pi l / \\sqrt{3}$', '$0$'], '$-\\frac{2\\pi l}{\\sqrt{3}}$.'),
            q('8/3 units', ['4/3 units', '8/3 units', '16/3 units', '3 units'], '$\\frac{8}{3}$ units.'),
            q('$F = \\overline{C}$', ['$F = \\overline{C}$', '$F = \\overline{A}$', '$F = B$', '$F = A \\cdot C$'], '$F=\\bar{C}$, matching the $\\bar{C}$ option.'),
            q('$6/\\sqrt{3}$', ['$\\sqrt{3}$', '$2/\\sqrt{3}$', '$3/\\sqrt{3}$', '$6/\\sqrt{3}$'], '$\\frac6{\\sqrt3}$'),
            q('$\\frac{2\\sqrt{3}}{3}$', ['$\\sqrt{3}$', '$\\frac{2\\sqrt{3}}{3}$', '$2$', '$3$'], '$2\\sqrt3/3$'),
            q('$\\frac{14\\sqrt{7}}{3}$', ['$14$', '$\\frac{14\\sqrt{7}}{3}$', '$7$', '$\\sqrt{7}$'], '$14\\sqrt7/3$, matching the $14\\sqrt7/3$ option.'),
            q('$\\frac{1}{2}\\ln(3) + j\\frac{\\pi}{2}$', ['$\\ln(3) + j\\frac{\\pi}{2}$', '$\\frac{1}{2}\\ln(3) + j\\frac{\\pi}{2}$', '$j\\pi$', '$0$'], '$\\frac12\\ln3+j\\pi/2$.'),
            q('$t = \\tau \\ln(2)$', ['$t = \\tau \\ln(2)$', '$t = 2\\tau \\ln(2)$', '$t = \\frac{\\tau}{2}$', '$t = \\tau$'], '$t=\\tau\\ln2$, matching the $\\tau\\ln2$ option.'),
            q('47/2', ['47', '47/2', '25/2', '25'], '$\\frac{47}{2}$, matching the correct option.'),
            q('$\\arctan\\left(\\frac{\\sqrt{3}}{2}\\right)$', ['$\\arctan(\\sqrt{3})$', '$\\arctan\\left(\\frac{\\sqrt{3}}{2}\\right)$', '$\\pi/3$', '$\\pi/6$'], '$\\arctan(\\sqrt3/2)$'),
        ];
        for (const item of same) expect(explanationNamesOther(item), item.answer).toBeNull();
    });

    it('needs an answer line, and never guesses between two named options', () => {
        expect(explanationNamesOther({ answer: '1', options: ['1', '2'], fixedExplanation: 'No line.' })).toBeNull();
        expect(explanationNamesOther(q('1', ['1', '2', '3', '4'], 'either 2 or 3'))).toBeNull();
    });
});

// "In Prob. 23, what is the maximum power dissipated in this starter?": 20 live
// questions leaned on a problem or a figure the learner never sees (2026-12-29).
describe('needsContext', () => {
    it('finds a question that leans on another problem or an unseen figure', () => {
        for (const text of [
            'In Prob. 23, what is the maximum power dissipated in this starter?', 'In Prob # 27, what is the maximum size of KVAR', 'In prob. 6, what load current',
            'In Prob. No. 32, when the voltages are in phase opposition', 'In problem # 19, calculate the starting torque.', 'If the lamp in the previous problem is placed in a room',
            'In the preceding\nproblem, the mechanical power developed is', 'A wood beam is loaded as shown in Fig. 2. What is', 'Find the force in figure 3.', 'the object shown below (Fig 3)?', 'the shaded portion of the figure below.',
        ]) expect(needsContext({ text }), text).toBeTruthy();
    });

    it('leaves alone one with its picture, and words that only look alike', () => {
        for (const text of [
            'Find the current in the circuit shown in the figure below. ![A 10 V source](x)', 'In the circuit shown, a 12 V source is in series with a 4 Ω resistor.',
            'Bon and John separately solved the same problem, which reduces to a quadratic.', 'Each term is the sum of the two previous numbers.', 'the linear portion of the stress-strain diagram',
            'No. 14 AWG annealed copper wire', 'The probability of 3 heads', 'A figure 30 cm high is reduced by 19%.', 'In a problem in which 3 men work', 'Write ten million in figures.',
        ]) expect(needsContext({ text }), text).toBeNull();
        expect(needsContext({ text: 'Which graph is shown in Fig. 2?', options: ['![a](1)', '![b](2)'] })).toBeNull();
        expect(findIssues({ text: 'In Prob. 23, find it.', options: ['1', '2'], answer: '1' })).toEqual([{ reason: 'needs-context', detail: { line: 'In Prob. 23' } }]);
    });
});

// A key nobody can work out (2026-12-30): the solution reaches 3506 and writes "≈ 3480".
describe('a result "rounded" to another number', () => {
    const doubt = (fixedExplanation, answer, text = 'How many milligrams?') => explanationDoubts(fixedExplanation, { text, answer });
    it('is found, in any unit and any typing', () => {
        expect(doubt('$$ m=3506\\ \\text{mg}\\approx3480\\ \\text{mg} $$', '3,480')).toBe('3506 ≈ 3480');
        expect(doubt('$$ d=0.1370\\ \\text{m}\\approx 138\\ \\text{mm} $$', '$138\\ \\text{mm}$')).toBe('0.1370 ≈ 138');
        expect(doubt('$$ \\Phi = 35,714\\ \\text{lm} \\approx 35,000\\ \\text{lumens} $$', '35,000 lumens')).toBe('35714 ≈ 35000');
        expect(doubt('$139(53)/(220 \\times 0.75) = 44.6 \\approx 44$ A.', '44 A')).toBe('44.6 ≈ 44');
        expect(doubt('It is = 15{,}688.75 A ≈ 15.6 kA', '15.6 kA')).toBeNull(); // a bare unit isn't read
        expect(doubt('$I = 15{,}688.75 \\text{ A} ≈ 15.4 \\text{ kA}$', '15.4 kA')).toBe('15688.75 ≈ 15.4');
    });
    it('is not a real rounding, a unit written another way, a step on the way, or the nearest choice asked for', () => {
        for (const [ex, key] of [
            ['$$ P=14014\\ \\text{W}\\approx 14.0\\ \\text{kW} $$', '14.0 kW'],
            ['$$ \\eta=0.7907\\approx 79.1\\% $$', '79.1%'],
            ['$$ N=2.5\\approx 3 $$', '3'],
            ['$$ I=864\\approx 865 $$', '865 W'], // a last digit: under half a percent
            ['$$ I=44.6\\approx 44 $$', '12 A'],
            ['$$ F=3506\\approx 3.48\\times10^{3} $$', '3.48 N'],
            ['$$ t=346.4\\ \\text{s}\\approx5\\ \\text{min} $$', '5 min and 47 sec'],
            ['$$ x=0\\approx 0 $$', '0'],
        ]) expect(doubt(ex, key), ex).toBeNull();
        expect(doubt('$$ A=0.197\\approx 0.200 $$', '0.200 kPa', 'What is most nearly the stress?')).toBeNull();
        expect(explanationDoubts('$$ m=3506\\approx3480 $$')).toBeNull();
    });
});

describe('explanationDoubts', () => {
    it('reads a solution that leans on its choices (2026-12-30, live)', () => {
        for (const text of ['The standard value that aligns with the options, though 1.0 is stated.', 'It is 900 kJ/kg, which is not an option.', '1111111 (all-ones form in the choices)']) expect(explanationDoubts(text), text).toBeTruthy();
        for (const text of ['The options suggesting standard alloys are incorrect.', 'March, not one of the choices, is another month.']) expect(explanationDoubts(text), text).toBeNull();
    });

    it('catches a choice equal to the key but written another way', () => {
        const twins = (key, other) => duplicateOptions(['$7$', other, '$9$', key], key);
        for (const [key, other] of [
            ['$\\frac{\\sqrt{3}}{3}$', '$\\frac{1}{\\sqrt{3}}$'], ['$25\\pi$', '$75\\pi/3$'], ['$\\frac{116}{495}$', '$\\frac{232}{990}$'],
            ['$\\frac{\\sqrt{6} - \\sqrt{2}}{4}$', '$\\frac{\\sqrt{3} - 1}{2\\sqrt{2}}$'], ['1/2', '0.5'], ['2√3', '√12'], ['$2^{8}$', '$16^2$'], ['-(1/4)', '$-0.25$'],
        ]) expect(twins(key, other), `${key} ${other}`).toEqual([1, 3]);
        for (const [key, other] of [
            ['1.0', '1'], ['1/2 A', '0.5 A'], ['$1\\frac{1}{2}$', '$\\frac{1}{2}$'], ['$10^{-23}$', '$10^{-19}$'], ['$10^{20} - 100$', '$10^{20} - 2^{10}$'],
            ['$7/0$', '$0/7$'], ['$\\sqrt[3]{8}$', '$\\sqrt{8}$'], ['$\\frac{x}{2}$', '$\\frac{2x}{4}$'], ['(1/2', '0.5'], ['1:2', '1/2'],
        ]) expect(twins(key, other), `${key} ${other}`).toBeNull();
        // Two wrong choices that match each other don't cost anyone a mark.
        expect(duplicateOptions(['3/13', '6/26', '1/2', '6/13'], '6/13')).toBeNull();
    });

    it('catches a key that only the key itself supports', () => {
        for (const text of ['In this review set, the maximum is 48.', 'OSI is keyed as the standard.', 'The marked code value is 48.', 'the ratio used in the source key']) {
            expect(explanationDoubts(text), text).toBeTruthy();
        }
        for (const text of ['The pulley is keyed to the shaft.', 'Review the set of forces.', 'A marked increase in current.']) expect(explanationDoubts(text), text).toBeNull();
    });

    // 2026-12-29: the arithmetic gives one number, then the key is put in its place.
    it('catches a solution that swaps its own result for the key', () => {
        for (const text of [
            '4. **Align with the standard board exam key value derived from exact fractional approximations.**', '4. **Match the intended board exam key value resulting from standard problem compilation.**',
            '4. **Adopt the keyed board exam value matching standard alternative parameter sets.**', '4. **Adopt the exam-keyed rounded value based on alternative denominator groupings.**',
            'Apply the natural-frequency relation and match the standard option.', 'The listed option corresponding to the standard problem value is 4165 W.', 'the nearest standard choice is 205 µF',
            'Nearest review option is P2.2 M.', 'The standard listed value for this item is 205 µF.', 'In practical multiple-choice treatment, the negative reading', 'The corresponding listed negative real line-voltage option is -210 V.',
            'The matching listed efficiency is approximately 85.1%.', '100 lm (scaled in options as 1,000 lm equivalent)', 'Using the tabulated rounded value gives 36.24 kW.', '(kept with the board exam key; see NOTES)',
            '(approximate balance point in exam conditions)', 'V ≈ 120 V from the standard item condition.', 'the standard rotor coefficient used in the review problem', "With the item's reference convention, the components are", '1.0 fc (numerical value in options)', 'Using the standard effective section for the strip gives', '(as printed; note that in standard review sets this matches 152)',
        ]) expect(explanationDoubts(text), text).toBeTruthy();
        for (const text of [
            'The nearest standard ratio is 3000:5.', '**Select the nearest standard size.**', 'Choose the nearest option. 0.7906 ≈ 0.8', 'Substitute the given values.', 'match the thermal capacity of the motor',
            'The smallest listed standard rating above 167 kVA is 200 kVA.', 'Among the listed fuels, bituminous coal is best.', 'Adopt the positive root.', 'Match the coefficients with the standard form.', 'the standard choice for direct-current instruments',
        ]) expect(explanationDoubts(text), text).toBeNull();
    });

    it("catches an explanation that admits its question doesn't fit (live bank, 2026-12-25)", () => {
        const live = [
            'The printed choices do not\n\ncontain $19.2$. The listed $0.192$ is the intended printed key.',
            'This result does not match the listed options under the stated signs.',
            'The printed 240 V result is not listed; the listed key corresponds to 220 V.',
            'indicating a likely typo in the original exam.',
            '**Select the closest matching option provided in the test item.**',
            // Missed until 2026-12-28.
            '\\approx 3650\\ \\text{kW}\\ \\text{(option typo for 3750 kW)}',
            'or a decimal-place print shift of one power of ten in the choices',
            'The keyed options correspond to the intended $L=20\\ \\text{mH}$ interpretation.',
            "which is not listed; the quiz's keyed option is the 7.434 A choice",
            'The printed option labels the numerical value as N; numerically it matches 494.424.',
            'The printed choice uses kPa for the same numerical value.',
            'The printed choices are phasor magnitudes, not angles.',
            '**Answer:** 2.8 s as written; no listed option matches.',
        ];
        for (const ex of live) expect(explanationDoubts(ex), ex).not.toBeNull();
        expect(findIssues({ answer: 'A', options: ['A', 'B'], fixedExplanation: live[0] })[0]).toMatchObject({ reason: 'explanation-doubts', detail: { line: expect.stringContaining('intended printed key') } });
    });

    it('stays quiet on rounding, a second root, and ordinary notes (live)', () => {
        const fine = [
            '**Round to the nearest choice.** 196.2 kPa is about 196 kPa.',
            'The other solution is about 107 kHz and is not among the choices.',
            'The 0.85% choice is a decimal shift.',
            'The key idea is that the key word is "slightly".',
            'None of the printed choices fits the data; the keyed choice is corrected to 176 days.',
            'The printed 60° is the angle; a 1,500 kW load gives the keyed value.',
            'The $98.6\\%$ option uses full-load copper loss.',
        ];
        for (const ex of fine) expect(explanationDoubts(ex), ex).toBeNull();
        expect(explanationDoubts(null)).toBeNull();
    });
});

describe('the other checks', () => {
    it('two options that read the same, and which two', () => {
        expect(duplicateOptions(['$2\\pi$', '2 \\pi', '3', '4'])).toEqual([0, 1]);
        expect(duplicateOptions(['$\\frac{8}{3}$', '8/3', '3', '4'])).toEqual([0, 1]);
        expect(duplicateOptions(['$120^\\circ$', '$120^{\\circ}$', '1', '2'])).toEqual([0, 1]);
        expect(duplicateOptions(['$\\sqrt{3}$', '$\\sqrt3$', '1', '2'])).toEqual([0, 1]);
        expect(duplicateOptions(['$\\left(x\\right)$', 'x.', '1', '2'])).toEqual([0, 1]);
        expect(duplicateOptions(['1', '2', '2', '3'])).toEqual([1, 2]);
        expect(duplicateOptions(['1', '2', '3', '4'])).toBeNull();
        expect(duplicateOptions(['$\\sqrt[3]{x+1}$', '$\\sqrt[3]{x + 1}$', '1', '2'])).toEqual([0, 1]);
    });

    // 2026-11-16: all 46 open findings in the live bank were of this kind, and
    // these, taken from them, are different options. Case, brackets and
    // operators matter in an option, unlike in an explanation's sentence.
    it('options that differ in case, brackets or an operator are not the same', () => {
        expect(duplicateOptions(['$h = \\frac{H}{R}(R - r)$', '$h = \\frac{R}{H}(H - r)$', '$h = \\frac{H}{R}(R + r)$', '$h = \\frac{H}{r}(R - r)$'])).toBeNull();
        // What a root or a function covers (both were false alarms, 2026-12-25).
        expect(duplicateOptions(['$\\sqrt[5]{x - 1}$', '$\\sqrt[5]{x} - 1$', '$x^5$', '$x$'])).toBeNull();
        expect(duplicateOptions(['y′ + (tan x)y = eˣ', 'y′ + tan(xy) = eˣ', 'a', 'b'])).toBeNull();
        expect(duplicateOptions(['$s^2 R$', '$s^2 r$', '$s K$', '$K^2 / s$'])).toBeNull();
        expect(duplicateOptions(['$1 - k^3$', '$1 - k^2$', '$k^3$', '$(1-k)^3$'])).toBeNull();
        expect(duplicateOptions(['$\\frac{180(n-2)}{n}$', '$\\frac{360}{n}$', '$180 - \\frac{360}{n^2}$', '$\\frac{180n - 2}{n}$'])).toBeNull();
        expect(duplicateOptions(['$\\vec{S} = \\vec{E} \\times \\vec{H}$', '$\\vec{S} = \\vec{E} \\cdot \\vec{H}$', 'a', 'b'])).toBeNull();
        expect(duplicateOptions(['$Var(X) = E[X^2] + (E[X])^2$', '$Var(X) = E[X^2] - (E[X])^2$', '$Var(X) = E[X] - E[X^2]$', '$Var(X) = (E[X])^2 - E[X^2]$'])).toBeNull();
        expect(duplicateOptions(['$(88 + (-45)) + (12 + 45)$', '$(88 + (-45) + 12) + 45$', 'a', 'b'])).toBeNull();
        expect(duplicateOptions(['(Smith, 2023)', 'Smith [1]', '1', '[1]'])).toBeNull();
        expect(duplicateOptions(['It is so (Smith, 2020).', 'It is so [Smith, 2020].', 'a', 'b'])).toBeNull();
    });

    it('learners: enough of them, and a wrong option clearly ahead of the key', () => {
        const pick = (option, learners, isKey = false) => ({ option, learners, isKey });
        expect(learnersChoseOther([pick('B', 4), pick('A', 1, true)])).toEqual({ option: 'B', chose: 4, right: 1, learners: 5 });
        expect(learnersChoseOther([pick('B', 2), pick('A', 1, true)])).toBeNull(); // 3 learners
        expect(learnersChoseOther([pick('B', 3), pick('A', 2, true)])).toBeNull(); // ahead by 1
    });

    it('findIssues lists every finding with what it found', () => {
        const issues = findIssues(q('0.853 H', ['0.853 H', '0.700 H', '0.953 H', '0.953 H'], 'The total inductance is $0.953\\ \\text{H}$.'));
        expect(issues).toEqual([{ reason: 'duplicate-options', detail: { options: [2, 3] } }]);
        const one = findIssues(q('0.853 H', ['0.853 H', '0.700 H', '0.953 H', '0.600 H'], 'It is 0.953 H.'));
        expect(one).toEqual([{ reason: 'explanation-names-other', detail: { option: '0.953 H', line: 'It is 0.953 H.' } }]);
    });
});
