import { describe, it, expect } from 'vitest';
import { layoutIssues, numbersIn, questionIssues, normalizeGenerated, withAnswerLine } from './questionChecks';

const good = {
  text: 'A 230 V, 60 Hz source feeds a 10 $\\Omega$ resistor. Find the current.',
  options: ['23 A', '2.3 A', '230 A', '0.23 A'],
  answer: '23 A',
  type: 'calculation',
  difficulty: 1,
  fixedExplanation: '**Given:** V = 230 V, R = 10 ohm. **Solution:** I = V/R = 23 A.',
};

describe('questionIssues', () => {
  it('passes a well-formed question', () => {
    expect(questionIssues(good)).toEqual([]);
  });

  it('flags the form errors models make', () => {
    expect(questionIssues({ ...good, answer: '24 A' })).toContain('The answer matches none of the options');
    expect(questionIssues({ ...good, options: ['23 A', '23 A', '1 A', '2 A'] })).toContain('Two options are the same');
    expect(questionIssues({ ...good, options: ['23 A', '1 A', '2 A'] })).toContain('Has 3 options, not 4');
    expect(questionIssues({ ...good, options: ['23 A', '1 A', '2 A', 'None of the above'] })).toContain('Uses "all/none of the above"');
    expect(questionIssues({ ...good, fixedExplanation: '' })).toContain('No worked explanation');
    expect(questionIssues({ ...good, text: 'Find $x' })).toEqual(expect.arrayContaining(['Unbalanced $ in the math']));
    expect(questionIssues(good, { expectedType: 'conceptual' })).toContain('Asked for conceptual, got calculation');
  });
});

describe('normalizeGenerated', () => {
  it('maps a letter answer and case-only mismatches onto the option text', () => {
    expect(normalizeGenerated({ ...good, answer: 'B' }).answer).toBe('2.3 A');
    expect(normalizeGenerated({ ...good, answer: '23 a' }).answer).toBe('23 A');
  });
  it('normalises type and difficulty', () => {
    const q = normalizeGenerated({ ...good, type: 'Calculation', difficulty: '7' });
    expect(q.type).toBe('calculation');
    expect(q.difficulty).toBe(3);
    expect(normalizeGenerated({ ...good, type: 'theory' }).type).toBe('conceptual');
  });
});

describe('the explanation’s layout', () => {
  const q = (fixedExplanation, over = {}) => ({ type: 'conceptual', options: ['4 A', '2 A'], answer: '2 A', fixedExplanation, ...over });
  const CONCEPT = '**Key idea:** k\n\n**Why:** w\n\n**Answer:** 2 A\n\n**Why the others are wrong:** o\n\n**Remember:** r';
  const WORKED = '**Key idea:** k\n\n**Given:** g\n\n**Find:** f\n\n**Solution:** s\n\n**Answer:** 2 A\n\n**Why the others are wrong:** o\n\n**Remember:** r';

  it('passes both layouts, whatever the question is filed as', () => {
    for (const type of ['conceptual', 'calculation']) {
      expect(layoutIssues(q(CONCEPT, { type }))).toEqual([]);
      expect(layoutIssues(q(WORKED, { type }))).toEqual([]);
    }
  });

  it('names the parts left out, in reading order', () => {
    expect(layoutIssues(q('**Why:** w\n\n**Remember:** r'))).toEqual(['The explanation is missing: Key idea, Answer, Why the others are wrong']);
    expect(layoutIssues(q('Just 2 A.', { type: 'calculation' }))).toEqual(['The explanation is missing: Key idea, Given, Find, Solution, Answer, Why the others are wrong, Remember']);
    expect(layoutIssues(q(''))).toEqual([]);
  });

  it('puts the Answer line before the parts that follow it, or last', () => {
    expect(withAnswerLine(q(CONCEPT.replace('**Answer:** 2 A\n\n', '')))).toMatchObject({ fixedExplanation: CONCEPT, answerFilled: true });
    expect(withAnswerLine(q('**Key idea:** k\n\n**Why:** w\n')).fixedExplanation).toBe('**Key idea:** k\n\n**Why:** w\n\n**Answer:** 2 A');
    expect(withAnswerLine(q('**Key idea:** k', { options: ['2 A at\nunity', '3 A'], answer: '2 A at\nunity' })).fixedExplanation).toMatch(/\*\*Answer:\*\* 2 A at unity$/);
  });

  it('keeps a line the AI wrote, even a wrong one, and adds none without a key or an explanation', () => {
    for (const x of [q(CONCEPT), q('**Answer:** 9 A'), q('', {}), q('**Why:** w', { answer: 'E' })]) expect(withAnswerLine(x)).toBe(x);
  });
});

describe('numbersIn', () => {
  it('reads small digits as the LaTeX that replaces them', () => {
    for (const [plain, latex] of [
      ['R₁ in series with R₂ = 2R₁', '$R_1$ in series with $R_2 = 2R_1$'], ['C₁₂', '$C_{12}$'], ['4.7 × 10³ Ω', '$4.7 \\times 10^3\\ \\Omega$'], ['½ kW', '$\\frac{1}{2}$ kW'],
    ]) expect(numbersIn(plain)).toEqual(numbersIn(latex));
    expect(numbersIn('R₁')).not.toEqual(numbersIn('$R_2$'));
  });
});
