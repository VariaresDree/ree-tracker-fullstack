import { describe, it, expect } from 'vitest';

// Repeated questions (2026-12-26): whether two stems with the same choices and key are the same question.
const { readStem, sameQuestion, findRepeats } = require('../src/engine/repeats');
const kind = (a, b) => sameQuestion(readStem(a), readStem(b));

describe('sameQuestion', () => {
    it('sees past typing: LaTeX, spacing, dashes and closing punctuation', () => {
        expect(kind('What is x² − 1 at x = 2?', 'What is $x^2 - 1$ at $x = 2$')).toBe('exact');
    });
    it('sees the same question reworded', () => {
        expect(kind('What decimal number is equivalent to binary number 1101?', 'What decimal number is equivalent to the binary number 1101?')).toBe('alike');
    });
    it('keeps apart a changed number, a changed sign and a turned word', () => {
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = 6 from the origin.')).toBeNull();
        expect(kind('Find the distance of the line 3x + 4y = 5 from the origin.', 'Find the distance of the line 3x + 4y = -5 from the origin.')).toBeNull();
        expect(kind('Which of these is a property of an ideal gas?', 'Which of these is not a property of an ideal gas?')).toBeNull();
    });
});

describe('findRepeats', () => {
    it('points each spare at the first copy, the exact one before a reworded one', () => {
        const rows = [
            { id: 'a', text: 'What is the formula for aluminum nitride?' },
            { id: 'b', text: 'Give the formula for aluminum nitride.' },
            { id: 'c', text: 'What is the formula for aluminum nitride' },
            { id: 'd', text: 'What gas is given off?' },
        ];
        expect(findRepeats(rows)).toEqual([{ id: 'b', keep: 'a', kind: 'alike' }, { id: 'c', keep: 'a', kind: 'exact' }]);
    });
});
