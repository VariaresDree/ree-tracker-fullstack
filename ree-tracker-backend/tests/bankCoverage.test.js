import { describe, it, expect } from 'vitest';

const { mergeCoverage } = require('../src/services/bankCoverage');

describe('mergeCoverage', () => {
    it('puts the learner’s counts beside every topic of the bank, old subject spellings together', () => {
        const topics = mergeCoverage({ Math_Algebra: 100, EE_Machines: 50, 'EE_AC_DC Machines': 5 }, [
            { subject: 'Mathematics', subtopic: 'Algebra', seen: 10, right: 7 },
            { subject: 'Math', subtopic: ' Algebra ', seen: 2, right: 1 },
            { subject: 'EE', subtopic: 'AC_DC Machines', seen: 6, right: 6 },
            { subject: 'EE', subtopic: 'Gone', seen: 3, right: 3 },
        ]);
        expect(topics).toEqual([
            { subject: 'Math', topic: 'Algebra', total: 100, seen: 12, right: 8 },
            { subject: 'EE', topic: 'Machines', total: 50, seen: 0, right: 0 },
            // Totals are cached: never more answered than there are.
            { subject: 'EE', topic: 'AC_DC Machines', total: 6, seen: 6, right: 6 },
        ]);
    });
});
