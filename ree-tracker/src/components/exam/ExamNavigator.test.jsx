// The navigator's strip can narrow a long sitting to the items still to do.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExamNavigator from './ExamNavigator';

const strip = () => screen.getAllByRole('button').filter((b) => b.dataset.index != null).map((b) => b.textContent);

describe('ExamNavigator', () => {
  it('shows only the unanswered and marked items on request, in a long sitting', () => {
    const answered = new Set(Array.from({ length: 30 }, (_, i) => i).filter((i) => i !== 4 && i !== 20));
    render(<ExamNavigator count={30} currentIndex={0} onSelect={vi.fn()} isAnswered={(i) => answered.has(i)} isMarked={(i) => i === 7} />);
    expect(strip()).toHaveLength(30);
    fireEvent.click(screen.getByRole('radio', { name: 'To do · 3' }));
    expect(strip()).toEqual(['5', '8', '21']);
  });

  it('offers no filter in a short sitting or in the review', () => {
    render(<ExamNavigator count={10} currentIndex={0} onSelect={vi.fn()} isAnswered={() => false} />);
    expect(screen.queryByRole('radio', { name: /To do/ })).toBeNull();
  });
});
