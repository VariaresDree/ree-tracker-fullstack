import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConfidenceMatrix from './ConfidenceMatrix';

const show = (matrix) => render(<MemoryRouter><ConfidenceMatrix stats={{ matrix }} /></MemoryRouter>);

describe('ConfidenceMatrix', () => {
  // Four bare counts: "13" says little without "of 89".
  it('says what share of the answers you were sure of were wrong, and drills them', () => {
    show({ hc: 76, hw: 13, lc: 57, lw: 71 });
    const sure = screen.getByRole('group', { name: 'When you were sure' });
    expect(sure).toHaveTextContent('89 answers');
    expect(sure).toHaveTextContent('Right85% 76');
    expect(sure).toHaveTextContent('Blind spots15% 13');
    const unsure = screen.getByRole('group', { name: 'When you weren’t sure' });
    expect(unsure).toHaveTextContent('Right anyway45% 57');
    expect(unsure).toHaveTextContent('Wrong55% 71');
    expect(screen.getByRole('link', { name: /Drill your blind spots/ })).toHaveAttribute('href', '/practice');
  });

  it('never rounds a blind spot away', () => {
    show({ hc: 249, hw: 1, lc: 0, lw: 0 });
    expect(screen.getByRole('group', { name: 'When you were sure' })).toHaveTextContent('Right99% 249');
    expect(screen.getByRole('group', { name: 'When you were sure' })).toHaveTextContent('Blind spots1% 1');
  });

  it('with no blind spots offers no drill, and a side with no answers says so', () => {
    show({ hc: 0, hw: 0, lc: 3, lw: 1 });
    expect(screen.getByRole('group', { name: 'When you were sure' })).toHaveTextContent('No answers yet');
    expect(screen.queryByRole('link', { name: /Drill your blind spots/ })).toBeNull();
  });
});
