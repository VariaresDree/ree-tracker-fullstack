// What a screen downloads before it can show. Library opened on a list of handouts
// and brought the maths typesetter (116 kB), the formula cards, the notebook and the
// upload code with it; Practice's setup screen waited for the question card. One
// plain import is enough to bring that back, and nothing on screen would show it.
import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { SRC_ROOT, walkImports } from './importGraph';

const downloads = (page) => {
  const { visited, packages } = walkImports([join(SRC_ROOT, page)], { staticOnly: true });
  return { files: [...visited].map((f) => f.slice(SRC_ROOT.length + 1).replace(/\\/g, '/')), packages: [...packages] };
};

describe('what a screen downloads first', () => {
  it('the walk sees a plain import, and stops at a lazy one', () => {
    // A page that does need the typesetter at once.
    expect(downloads('pages/SittingReview.jsx').files).toContain('components/LatexRenderer.jsx');
    expect(downloads('pages/Library.jsx').files).toContain('components/ErrorBoundary.jsx');
  });

  it.each(['pages/Library.jsx', 'pages/Practice.jsx', 'pages/Today.jsx', 'pages/Exams.jsx', 'pages/Progress.jsx', 'pages/Account.jsx', 'pages/admin/Admin.jsx'])('%s comes without the maths typesetter', (page) => {
    const { files, packages } = downloads(page);
    expect(files).not.toContain('components/LatexRenderer.jsx');
    expect(packages.filter((p) => p.startsWith('katex'))).toEqual([]);
  });

  it('a learner’s handouts come without the upload code', () => {
    const { packages } = downloads('features/materials/CloudVaultTab.jsx');
    expect(packages).not.toContain('firebase/storage');
    expect(packages).not.toContain('browser-image-compression');
  });
});
