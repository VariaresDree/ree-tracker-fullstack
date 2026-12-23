import { describe, it, expect } from 'vitest';
import { BOX, cutOf, placed } from './crop';

describe('placing a photo in the circle', () => {
  const wide = { w: 1200, h: 800 };

  it('always covers the circle, however far it’s dragged or zoomed', () => {
    const p = placed(wide, { zoom: 1, x: 9999, y: 50 });
    expect(p.scale).toBeCloseTo(BOX / 800);
    expect(p.x).toBeCloseTo((1200 * p.scale - BOX) / 2); // stops at the photo's edge
    expect(p.y).toBe(0); // nothing spare up or down
    expect(placed(wide, { zoom: 2, x: 0, y: -9999 }).y).toBeCloseTo(-BOX / 2);
  });

  it('cuts the square that shows: the middle, then what was dragged into view', () => {
    expect(cutOf(wide, { zoom: 1, x: 0, y: 0 })).toEqual({ sx: 200, sy: 0, side: 800 });
    expect(cutOf(wide, { zoom: 1, x: 9999, y: 0 })).toEqual({ sx: 0, sy: 0, side: 800 }); // dragged right: its left edge
    expect(cutOf(wide, { zoom: 2, x: 0, y: 0 })).toEqual({ sx: 400, sy: 200, side: 400 });
  });
});
