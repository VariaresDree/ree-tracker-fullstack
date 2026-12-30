// @vitest-environment node
// The app's own font files (scripts/build-fonts.py): no other company's server between a
// learner and the text, and the signs the question bank writes in the same font as the words.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (file) => fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
const html = read('index.html');
const css = read('src/styles/index.css');
const script = read('scripts/build-fonts.py');
const faces = [...css.matchAll(/@font-face \{[^}]*\}/g)].map(([face]) => ({
  family: /font-family: '([^']+)'/.exec(face)[1],
  file: /url\('([^']+)'\)/.exec(face)[1],
  ranges: /unicode-range: ([^;]+);/.exec(face)[1].split(', ').map((r) => r.slice(2)),
}));
const own = faces.filter((f) => f.file.startsWith('../'));
const inRange = (code, ranges) => ranges.some((r) => {
  const [first, last = first] = r.split('-').map((x) => parseInt(x, 16));
  return code >= first && code <= last;
});

// Outside $...$ in nine or more live questions on 2026-12-30.
const USED = [
  0x2212, 0xB2, 0x3A9, 0xB0, 0xD7, 0xB3, 0x221A, 0x3C0, 0x2011, 0x207B, 0xB7, 0x2019, 0x2082, 0x3BC, 0x2076, 0x20B1, 0x2013, 0x2081,
  0x3B8, 0xB9, 0x2074, 0x201C, 0x201D, 0xB5, 0x202F, 0x2080, 0xBD, 0x2075, 0x2032, 0xF7, 0xA7, 0x2078, 0x3C9, 0x2077, 0x2083, 0x394,
  0x2079, 0x222B, 0x2070, 0xB1, 0x3C1, 0x3A6, 0x2026, 0x2033, 0x3C6, 0x2192, 0x207F, 0x3B1, 0x2084, 0x3B5, 0x2248, 0x3C3, 0x2E3,
  0x2086, 0x3B4, 0x3C4, 0x207A, 0x2264, 0x3B2, 0x221E, 0x3B3, 0x3BB, 0x2088, 0x2014, 0x3B7, 0x2085, 0x2265, 0x3A3, 0x2153, 0x3D5, 0xBC,
  0x1D57, 0x3BD, 0xBE, 0x2154, 0x2202, 0x2099, 0x2087, 0x2220, 0x221D,
];

describe('the app’s fonts', () => {
  it('come from the app, not Google', () => {
    expect(html + css).not.toMatch(/fonts\.(googleapis|gstatic)/);
    for (const { file } of own) expect(fs.existsSync(path.resolve(process.cwd(), 'src/styles', file)), file).toBe(true);
  });

  it('hold the signs the questions write, in the font of the words', () => {
    const inter = faces.filter((f) => f.family === 'Inter').flatMap((f) => f.ranges);
    expect(USED.filter((code) => !inRange(code, inter)).map((code) => code.toString(16))).toEqual([]);
  });

  it('draw the root as the formulas do, not as Inter does, which looks like a tick', () => {
    const root = faces.filter((f) => f.family === 'Inter' && inRange(0x221A, f.ranges));
    expect(root.map((f) => f.file)).toEqual(['katex/dist/fonts/KaTeX_Main-Regular.woff2']);
  });

  it('say the same characters in the stylesheet as the files were built with', () => {
    const built = (name) => new RegExp(`^${name} = '([^']+)'`, 'm').exec(script)[1].split(' ');
    for (const { family, file, ranges } of own) {
      expect(ranges, `${family} ${file}`).toEqual(built(file.includes('symbols') ? 'SYMBOLS' : 'LATIN'));
    }
  });
});
