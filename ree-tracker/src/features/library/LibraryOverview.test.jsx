import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LibraryOverview from './LibraryOverview';

describe('LibraryOverview', () => {
  it('writes big counts with separators', () => {
    render(<LibraryOverview serverStats={{ total: 37487, math: 13810, esas: 11268, ee: 12409 }} vaultMetadata={{}} resyncVaultMetadata={() => {}} />);
    for (const n of ['37,487', '13,810', '11,268', '12,409']) expect(screen.getByText(n)).toBeInTheDocument();
  });
});
