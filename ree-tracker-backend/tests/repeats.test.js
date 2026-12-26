import { describe, it, expect } from 'vitest';

// Repeated questions (2026-12-26): whether two stems with the same choices and key are the same question.
const { readStem, sameQuestion, wordsApart, findRepeats } = require('../src/engine/repeats');
const kind = (a, b) => sameQuestion(readStem(a), readStem(b));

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
    it('sees the same question reworded', () => {
        expect(kind('What is the resonant frequency of the series RLC circuit?', 'What is the resonant frequency of a series RLC circuit in Hz?')).toBe('alike');
    });
    it('keeps apart a changed number, a changed sign and a turned word', () => {
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = 6 from the origin.')).toBeNull();
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = -5 from the origin.')).toBeNull();
        expect(kind('Which of these is a property of an ideal gas?', 'Which of these is not a property of an ideal gas?')).toBeNull();
    });
});

describe('wordsApart', () => {
    it('names the words only one of them has', () => {
        expect(wordsApart('A coil is one meter long. Find its flux.', 'A coil is one metre long. Find its flux.')).toEqual({ stays: ['meter'], goes: ['metre'] });
    });
});

describe('findRepeats', () => {
    it('points each spare at the first copy, the exact one before a reworded one', () => {
        const rows = [
            { id: 'a', text: 'What is the formula for aluminum nitride?' },
            { id: 'b', text: 'Give the chemical formula for aluminum nitride.' },
            { id: 'c', text: 'What is the formula for aluminum nitride' },
            { id: 'd', text: 'What gas is given off?' },
        ];
        expect(findRepeats(rows)).toEqual([{ id: 'b', keep: 'a', kind: 'alike' }, { id: 'c', keep: 'a', kind: 'exact' }]);
    });
});
