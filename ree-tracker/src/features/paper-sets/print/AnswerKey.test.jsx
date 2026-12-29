// The printed key: letters in tens, and a solution in pieces that can cross a column.
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { answerKeyBlocks } from './blocks';

const item = (n, extra = {}) => ({
  n, subject: 'EE', subtopic: 'Electric Circuits 1', text: 'q', options: ['1 A', '2 A', '3 A', '4 A'], answerIndex: 1, answerLetter: 'B', answer: '2 A',
  explanation: '**Key idea:** Ohm’s law.\n\n**Solution:**\n1. **Divide.** 12/6\n2. **Read.** 2 A\n\n**Answer:** 2 A\n\n**Remember:** $I=V/R$.', ...extra,
});
const draw = (items) => ({ setLabel: 'SET A', keyVersion: 'v1', plan: { title: 'EE' }, sections: [], items });
const show = (block) => render(block.node).container;

describe('answerKeyBlocks', () => {
  it('prints the letters in tens, a table for each hundred, and marks one that matches no option', () => {
    const items = Array.from({ length: 125 }, (_, i) => item(i + 1, i === 3 ? { answerIndex: -1, answerLetter: undefined } : {}));
    const { top, solutions } = answerKeyBlocks(draw(items), { solutions: false, setCode: 'K7P2' });
    expect(solutions).toEqual([]);
    expect(top.map((b) => b.key)).toEqual(['key:head', 'key:table:0', 'key:table:100', 'key:note']);
    const table = show(top[1]);
    expect(table.querySelectorAll('.ree-key-ten')).toHaveLength(10);
    expect(table.querySelector('.ree-key-ten:nth-child(2) .ree-key-row').textContent).toBe('11B');
    expect(table.querySelector('[data-n="4"]').dataset.letter).toBe('-');
  });

  it('heads a solution with its number, letter and option, and gives each step its own piece', () => {
    const { solutions } = answerKeyBlocks(draw([item(1), item(2, { explanation: '' })]), { solutions: true, setCode: 'K7P2' });
    expect(solutions.map((b) => b.key)).toEqual(['key:sol:1', 'key:sol:1:1', 'key:sol:1:2', 'key:sol:1:3', 'key:sol:2']);
    const head = show(solutions[0]);
    expect(head.querySelector('.ree-sol-num').textContent).toBe('1');
    expect(head.querySelector('.ree-sol-answer').textContent).toBe('B2 A');
    expect(head.textContent).toContain('Key idea.Ohm’s law.');
    expect(show(solutions[1]).textContent).toBe('1Divide. 12/6');
    expect(show(solutions[4]).textContent).toContain('No worked solution is stored for this item yet.');
    // The answer is in the heading, so the "Answer:" line isn't printed again.
    expect(solutions.some((b) => /Answer/.test(show(b).textContent))).toBe(false);
    expect(solutions[0].gapMm).toBeGreaterThan(solutions[1].gapMm);
  });
});
