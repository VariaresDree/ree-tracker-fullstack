import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Stat } from './Stat';

describe('Stat', () => {
  it('writes a big figure with separators and keeps its decimals', () => {
    render(<><Stat value={5123} /><Stat value={48} precision={1} /></>);
    expect(screen.getByText('5,123')).toBeInTheDocument();
    expect(screen.getByText('48.0')).toBeInTheDocument();
  });

  it('shows a value in words as it is: “<1” read as 0', () => {
    render(<Stat label="Chance of passing" value="<1" suffix="%" />);
    expect(screen.getByText(/<1/)).toHaveTextContent('<1%');
  });
});
