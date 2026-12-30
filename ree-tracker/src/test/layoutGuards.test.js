// @vitest-environment node
// The layout standard (components/ui/Page.jsx, FEATURES.md › Layout
// standard), as far as a scan of the source can hold it:
//   - routed screens sit in <Page>: no hand-rolled `max-w-*xl mx-auto` page
//     frame, and no max-w-5xl (a width Page doesn't have)
//   - surfaces take the card radius, never Tailwind's rounded-xl/2xl
//   - page grids are <Grid>, sized by the room they have: a viewport
//     breakpoint for 3 or 4 columns ignored the 288px sidebar
// Each list of exceptions says why.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'src');
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.jsx?$/.test(entry.name) && !/\.test\.jsx?$/.test(entry.name)) files.push(full);
  }
})(SRC);
const rel = (f) => path.relative(SRC, f).split(path.sep).join('/');
const scan = (pattern, allow = {}) => files.flatMap((f) => {
  if (allow[rel(f)]) return [];
  return fs.readFileSync(f, 'utf8').split('\n')
    .map((line, i) => (pattern.test(line) ? `${rel(f)}:${i + 1}  ${line.trim().slice(0, 140)}` : null))
    .filter(Boolean);
});

describe('layout standard', () => {
  it('pages sit in <Page>, not a hand-rolled frame', () => {
    expect(scan(/max-w-5xl/)).toEqual([]);
    expect(scan(/max-w-[3-6]xl[^'"`]*mx-auto|mx-auto[^'"`]*max-w-[3-6]xl/, {
      'components/ui/Page.jsx': 'the frame itself',
    })).toEqual([]);
  });

  it('surfaces take the card radius, not rounded-xl or rounded-2xl', () => {
    expect(scan(/\brounded-(xl|2xl)\b/)).toEqual([]);
  });

  it('no text is under 12px', () => {
    expect(scan(/text-\[(0?\.[0-6]\d*rem|0?\.7(?:[0-4]\d*)?rem|\d(\.\d+)?px|1[01](\.\d+)?px)\]/)).toEqual([]);
  });

  // Lessons were 13.7px on a phone, under the buttons' 14 to 16, and a card's details 11.6px.
  it('reading text is 16px or more on a phone, a formula card\'s details 15px', () => {
    const css = fs.readFileSync(path.join(SRC, 'styles/index.css'), 'utf8');
    const least = (token) => Number(new RegExp(`${token}:\\s*(?:clamp\\()?([\\d.]+)rem`).exec(css)[1]) * 16;
    expect(least('--fluid-base')).toBeGreaterThanOrEqual(16);
    expect(least('--fluid-fine')).toBeGreaterThanOrEqual(15);
  });

  // A 0.01ms transition on every element made a formula measure its old size.
  it('reduced motion means no transition at all, not a very short one', () => {
    const css = fs.readFileSync(path.join(SRC, 'styles/index.css'), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{[^}]*transition: none !important;/);
    expect(css).not.toMatch(/transition-duration:\s*0?\.\d+m?s/);
  });

  it('page grids follow the room they have (<Grid>), not the window', () => {
    expect(scan(/(?<![@\w-])(md|lg|xl):grid-cols-[3-6]\b/, {
      'components/ui/Grid.jsx': 'documents the rule it replaces',
      // Forms and dialogs: their width is the dialog's, not the page's.
      'features/library/QuestionEditModal.jsx': 'admin question editor (dialog)',
      'features/library/ManualIngestionForm.jsx': 'a form',
      'features/exams/HostBattleModal.jsx': 'a dialog',
      'features/reference/ReferenceAdminV2.jsx': 'admin forms',
      'features/account/SecuritySettings.jsx': 'a form',
    })).toEqual([]);
  });

  // Headings had been set by hand in six sizes and weights for the same job.
  it('a heading takes one of the set: .text-h1/h2/h3, or the group label', () => {
    const allow = [
      /^components\/ui\//, // Card's and Modal's own titles
      /^features\/lessons\//, // reading pages, set larger
      /^features\/paper-sets\/print\//, /^pages\/PrintFormulas/, // paper
      /^features\/conversion\/ConvertDrill/, // the question being asked
    ];
    const onTheSet = /\btext-h[123]\b|\bsr-only\b|\btext-eyebrow\b|\btext-display\b|\btext-sm font-semibold text-muted2\b/;
    const found = files.filter((f) => !allow.some((a) => a.test(rel(f)))).flatMap((f) => {
      const src = fs.readFileSync(f, 'utf8');
      return [...src.matchAll(/<h[1-3]\b(?:[^>{]|\{[^}]*\})*>/g)]
        // A second size or weight beside the style is a heading set by hand again.
        .filter((m) => !onTheSet.test(m[0]) || (/\btext-h[123]\b/.test(m[0]) && /\btext-(xs|sm|base|lg|xl|\dxl|fluid-)|\bfont-(light|normal|medium|semibold|bold|extrabold|black)\b/.test(m[0])))
        .map((m) => `${rel(f)}:${src.slice(0, m.index).split('\n').length}`);
    });
    expect(found).toEqual([]);
  });

  // Eight Library sections opened eight ways. The Question bank isn't here: it
  // opens on its overview card, as the owner asked.
  it.each([
    'pages/Library.jsx', // Formula cards
    'features/lessons/LessonsTab.jsx',
    'features/materials/CloudVaultTab.jsx',
    'features/links/LinksTab.jsx',
    'features/my-files/MyFilesTab.jsx',
    'features/quiz-launcher/QuizLauncherTab.jsx',
    'features/conversion/ConversionTab.jsx',
    'features/notebook/NotebookTab.jsx',
    'features/vault/BookmarkVaultTab.jsx',
    'pages/admin/Admin.jsx', // Formula cards
    'features/analytics/ExplanationReview.jsx',
    'features/admin/syllabus/SyllabusAdmin.jsx',
    'features/admin/learners/LearnersPanel.jsx',
    'features/admin/learners/ProfilesPanel.jsx',
    'features/admin/learners/BadgesPanel.jsx',
    'features/assigned-exams/admin/AssignedExamsAdmin.jsx',
    'features/admin/ai/AiStatusPanel.jsx',
    'features/admin/health/AppHealthPanel.jsx',
  ])('%s has its <SectionHeader>', (file) => {
    expect(fs.readFileSync(path.join(SRC, file), 'utf8')).toMatch(/<SectionHeader\b/);
  });

  it('a filled button is <Button>', () => {
    const found = files.filter((f) => !rel(f).startsWith('components/ui/')).flatMap((f) => {
      const src = fs.readFileSync(f, 'utf8');
      return [...src.matchAll(/<button\b(?:[^>{]|=>|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)]
        .filter((m) => /(?<![\w:-])bg-(\[var\(--accent\)\]|accent)(?![\w/])/.test(m[0]))
        .map((m) => `${rel(f)}:${src.slice(0, m.index).split('\n').length}`);
    });
    expect(found).toEqual([]);
  });
});

// A screen's hero is <Card variant="hero">: the accent wash, the elevation
// and the large inset in one, held to contrast in every theme. It had been
// assembled by hand from `elevated glow` (and sometimes `grain`) a different
// way on each screen.
describe('hero cards', () => {
  it('a hero is variant="hero", not an elevated glow card', () => {
    expect(scan(/<Card\b[^>]*\belevated glow\b/)).toEqual([]);
  });
});

// Numbers that change in place (a countdown, a streak, a score, a count)
// keep their width when a digit changes, so a pill or tile doesn't jitter:
// the primitives that show them set tabular figures for everything inside.
describe('tabular figures', () => {
  it.each(['Badge', 'StatusPill', 'Stat', 'KpiTile'])('%s keeps tabular-nums', (name) => {
    expect(fs.readFileSync(path.join(SRC, `components/ui/${name}.jsx`), 'utf8')).toMatch(/\btabular-nums\b/);
  });
});

// The sidebar is glass like the page's cards, so the theme's texture runs
// behind it; its current page glows in the accent (a shadow, which forced
// colours drop, keeping the accent edge).
describe('sidebar surface', () => {
  const src = fs.readFileSync(path.join(SRC, 'layouts/Sidebar.jsx'), 'utf8');
  it('is a glass surface, not a solid card colour', () => {
    const aside = src.match(/<aside className=\{[^\n]*/)?.[0] ?? '';
    expect(aside).toMatch(/\bsurface-glass\b/);
    expect(aside).not.toMatch(/\bbg-surface\b/);
  });
  it('marks the current page with the accent edge and a glow', () => {
    const active = src.match(/const ACTIVE = '([^']*)'/)?.[1] ?? '';
    expect(active).toMatch(/border-l-\[var\(--accent\)\]/);
    expect(active).toMatch(/shadow-\[inset_0_0_0_1px_color-mix/);
  });
});
