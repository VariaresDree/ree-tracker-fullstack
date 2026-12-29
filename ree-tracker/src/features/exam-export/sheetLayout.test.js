// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  OMR_SPEC, SHEET_INK, answerSheetGeometry, decodeIdBits, encodeIdBits, fiducialCentres, layoutHash, parseQrPayload, qrPayload,
} from './sheetLayout';

describe('the scannable answer sheet', () => {
  const geo = (n, opts = 4, paper = 'a4') => answerSheetGeometry({
    optionCounts: Array.isArray(n) ? n : Array(n).fill(opts), paper, printId: 'K7P29QXAM3TD', keyVersion: 'abc12', meta: { setLabel: 'SET B', setCode: 'K7P2-9QXA-M3TD' },
  });
  const PAPERS = ['a4', 'letter', 'long'];
  const first = (p, n) => p.bubbles.find((b) => b.n === n && b.k === 0);

  it('lies on its side, a hundred numbers in five blocks of twenty with a break at ten, on every paper', () => {
    for (const paper of PAPERS) {
      const g = geo(100, 4, paper);
      expect(g.w, paper).toBeGreaterThan(g.h);
      expect(g.pages, paper).toHaveLength(1);
      const p = g.pages[0];
      expect(p.bubbles, paper).toHaveLength(500); // A to E, whatever the questions have
      expect(first(p, 2).cx).toBe(first(p, 1).cx);
      expect(first(p, 2).cy).toBeGreaterThan(first(p, 1).cy);
      expect(first(p, 21).cy).toBe(first(p, 1).cy);
      expect(first(p, 21).cx).toBeGreaterThan(first(p, 1).cx);
      const step = first(p, 2).cy - first(p, 1).cy;
      expect(first(p, 11).cy - first(p, 10).cy).toBeCloseTo(step + 6, 6);
    }
  });

  it('keeps every box inside the corner squares, and clear of its neighbours', () => {
    for (const paper of PAPERS) for (const options of [4, 5, 6]) {
      const g = geo(100, options, paper);
      const p = g.pages[0];
      expect(g.letters).toBe(Math.max(5, options));
      p.bubbles.forEach((b) => {
        expect(b.cx - b.w / 2).toBeGreaterThan(OMR_SPEC.content);
        expect(b.cx + b.w / 2).toBeLessThan(g.w - OMR_SPEC.content);
        expect(b.cy + b.h / 2).toBeLessThan(g.h - OMR_SPEC.content);
      });
      const [a, b] = p.bubbles;
      expect(b.cx - a.cx - a.w, `${paper} ${options}`).toBeGreaterThan(0.7);
      // The disc the scanner samples is inside the box; the paper it compares with is outside.
      expect(a.r * 0.55).toBeLessThan(a.w / 2);
      expect(a.r * 1.35).toBeGreaterThan(a.h / 2);
    }
  });

  it('prints all hundred numbers, but reads only the paper’s own', () => {
    const p = geo(30).pages[0];
    expect(p.labels).toHaveLength(100);
    expect(p.labels.filter((l) => !l.pale).map((l) => l.n)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    expect(new Set(p.bubbles.map((b) => b.n)).size).toBe(30);
    expect(p.boxes.filter((b) => b.pale)).toHaveLength(350);
    expect(p.text.some((t) => t.str === 'This page: items 1 to 30. Stop at number 30.')).toBe(true);
  });

  it('nothing printed comes within 2 mm of a corner square or the code strip', () => {
    for (const paper of PAPERS) {
      const g = geo(100, 4, paper);
      const p = g.pages[0];
      const keep = [
        ...p.fiducials.map((f) => ({ x: f.x - 5.5, y: f.y - 5.5, w: 11, h: 11 })),
        { x: p.idCells[0].x - 2, y: p.idCells[0].y - 2, w: p.idCells.at(-1).x + 7 - p.idCells[0].x, h: 7 },
      ];
      const spans = p.shapes.map((s) => {
        const xs = s.t === 'rect' ? [s.x, s.x + s.w] : s.t === 'line' ? [s.x1, s.x2] : s.pts.map((q) => q[0]);
        const ys = s.t === 'rect' ? [s.y, s.y + s.h] : s.t === 'line' ? [s.y1, s.y2] : s.pts.map((q) => q[1]);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), s };
      });
      keep.forEach((k) => spans.forEach((q) => {
        expect(q.x0 < k.x + k.w && q.x1 > k.x && q.y0 < k.y + k.h && q.y1 > k.y, `${paper} ${JSON.stringify(q.s)}`).toBe(false);
      }));
    }
  });

  it('names every ink it uses, and never PRC’s own identity as its maker', () => {
    const p = geo(100).pages[0];
    [...p.shapes.flatMap((s) => [s.fill, s.stroke]), ...p.text.map((t) => t.color)].filter(Boolean).forEach((c) => expect(SHEET_INK).toHaveProperty(c));
    const all = p.text.map((t) => t.str).join(' ');
    expect(all).toContain('REE.ai PRACTICE ANSWER SHEET');
    expect(all).not.toMatch(/PROFESSIONAL REGULATION COMMISSION/i);
  });

  it('a long paper runs over pages, each with its squares, strip and QR naming the page', () => {
    const g = geo(300, 6);
    expect(g.pages).toHaveLength(3);
    g.pages.forEach((p, i) => {
      expect(p.fiducials).toEqual(fiducialCentres('a4'));
      expect(decodeIdBits(p.idCells.map((c) => (c.filled ? 1 : 0)))).toEqual({ paper: 'a4', pageIndex: i, hash: g.hash });
      expect(parseQrPayload(p.qr.payload)).toMatchObject({ printId: 'K7P29QXAM3TD', pageIndex: i, pageCount: g.pages.length, paper: 'a4', keyVersion: 'abc12' });
    });
    expect(g.pages.flatMap((p) => p.bubbles).filter((b) => b.k === 0).map((b) => b.n)).toEqual(Array.from({ length: 300 }, (_, i) => i + 1));
  });

  it('the ID strip round-trips, and a flipped bit, a missing guard or an unknown paper is refused', () => {
    const bits = encodeIdBits({ paper: 'long', pageIndex: 5, hash: 1023 });
    expect(bits).toHaveLength(20);
    expect(decodeIdBits(bits)).toEqual({ paper: 'long', pageIndex: 5, hash: 1023 });
    for (let i = 0; i < 20; i += 1) {
      const flipped = bits.slice();
      flipped[i] ^= 1;
      expect(decodeIdBits(flipped), `cell ${i}`).toBeNull();
    }
    expect(decodeIdBits(bits.slice().reverse())).toBeNull();
  });

  it('the layout hash changes with the set and with the option counts', () => {
    const a = layoutHash('K7P29QXAM3TD', [4, 4, 4]);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1024);
    expect(layoutHash('K7P29QXAM3TD', [4, 4, 5])).not.toBe(a);
    expect(layoutHash('A7P29QXAM3TD', [4, 4, 4])).not.toBe(a);
  });

  it('the QR names the set, page, paper and key version, never the answers', () => {
    const payload = qrPayload({ printId: 'K7P29QXAM3TD', keyVersion: 'abc12', pageIndex: 0, pageCount: 2, paper: 'letter' });
    expect(payload).toBe('REE2:K7P29QXAM3TD:P1/2:LT:KABC12');
    expect(payload).toMatch(/^[0-9A-Z $%*+\-./:]+$/);
    expect(parseQrPayload('REE|abc|v1')).toBeNull();
  });
});
