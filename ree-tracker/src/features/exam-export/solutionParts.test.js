import { describe, it, expect } from 'vitest';
import { solutionParts } from './solutionParts';

const item = (explanation, extra = {}) => ({
  explanation, options: ['5 J', '$7.5\\ \\mu\\text{J}$', '1,200 W', '$30^\\circ$'], answerIndex: 1, answerLetter: 'B', ...extra,
});
const short = (parts) => parts.map((p) => `${p.label || ''}|${p.n || ''}|${p.md}`);

describe('solutionParts', () => {
  it('gives the labelled parts in order, with each numbered step and its formula apart', () => {
    const parts = solutionParts(item('Calculation:\n\n**Key idea:** Energy is $W=Q^2/2C$.\n\n**Given:** $C=60$ pF\n\n**Solution:**\n1. **Substitute.**\n\n\n$$\nW=\\frac{Q^2}{2C}\n$$\n\n\n2. **Solve.** 7.5\n\n**Answer:** $7.5\\ \\mu\\text{J}$.\n\n**Remember:** $W=Q^2/2C$.'));
    expect(short(parts)).toEqual([
      'Key idea||Energy is $W=Q^2/2C$.',
      'Given||$C=60$ pF',
      '|1|**Substitute.**\n\n$$\nW=\\frac{Q^2}{2C}\n$$',
      '|2|**Solve.** 7.5',
      'Remember||$W=Q^2/2C$.',
    ]);
  });

  it('leaves out an answer line only when it repeats the option', () => {
    const answers = (line, extra) => solutionParts(item(`**Key idea:** x\n\n**Answer:** ${line}`, extra)).filter((p) => p.label === 'Answer').map((p) => p.md);
    expect(answers('7.5 μJ')).toEqual([]);
    expect(answers('B. $7.5\\ \\mu\\text{J}$, matching the 7.5 μJ option.')).toEqual([]);
    expect(answers('$1200\\ \\text{W}$', { answerIndex: 2, answerLetter: 'C' })).toEqual([]);
    expect(answers('30°', { answerIndex: 3, answerLetter: 'D' })).toEqual([]);
    expect(answers('5 J, matching the 5 J option.')).toEqual(['5 J']); // it works out another option: say so
    expect(answers('7.5 μJ', { answerIndex: -1 })).toEqual(['7.5 μJ']);
  });

  it('cuts a long part at its paragraphs, a formula staying with the words before it', () => {
    const parts = solutionParts(item('The distance is\n\n\n\n$$\nd = \\frac{1}{2}\n\n+ 1\n$$\n\n\n\nThen\nit is 13.\n\n$$\n13\n$$'));
    expect(parts.map((p) => p.md)).toEqual(['The distance is\n\n$$\nd = \\frac{1}{2}\n\n+ 1\n$$', 'Then', 'it is 13.\n\n$$\n13\n$$']);
  });

  it('keeps a list and a table whole, and numbers in a formula out of the steps', () => {
    expect(solutionParts(item('**Why the others are wrong:**\n- One.\n- Two.'))).toHaveLength(1);
    expect(solutionParts(item('**Why:** See:\n\n| a | b |\n|---|---|\n| 1 | 2 |')).map((p) => p.md)).toEqual(['See:', '| a | b |\n|---|---|\n| 1 | 2 |']);
    expect(solutionParts(item('**Solution:** $$\n1. x\n2. y\n$$'))).toHaveLength(1);
  });

  it('is empty when nothing is stored', () => {
    expect(solutionParts(item(''))).toEqual([]);
    expect(solutionParts(item(null))).toEqual([]);
  });
});
