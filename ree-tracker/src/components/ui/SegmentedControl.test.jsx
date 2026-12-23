import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SegmentedControl } from './SegmentedControl';

const across = (n, props) => {
  render(<SegmentedControl label="View" value="0" onChange={() => {}} options={Array.from({ length: n }, (_, i) => ({ value: String(i), label: `Choice ${i}` }))} {...props} />);
  const { style } = screen.getByRole('radiogroup', { name: 'View' });
  return [style.getPropertyValue('--cols'), style.getPropertyValue('--cols-phone')];
};

describe('SegmentedControl', () => {
  it('puts six or more on two rows on a phone, where their names ran into each other', () => {
    expect(across(6)).toEqual(['6', '3']);
  });
  it('keeps a few on one row, and a set number of columns as set', () => {
    expect(across(4)).toEqual(['4', '4']);
  });
  it('keeps a number of columns it was given', () => {
    expect(across(6, { columns: 6 })).toEqual(['6', '6']);
  });
});
