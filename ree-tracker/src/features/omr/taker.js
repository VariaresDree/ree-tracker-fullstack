// src/features/omr/taker.js
//
// What a taker shades about themselves, beside the answers: the letter of their question set
// and their examinee number. Read on the page's own scale of empty and marked (decide.js).
// Never guessed: a place shaded twice, faintly, or skipped between two others
// makes the whole number unclear.
import { bubbleFill, refineOffsets, SAMPLING } from './sample';
import { decideRows } from './decide';

/**
 * The number from its places' readings (decideRows), left to right.
 * @returns {{ number: string|null, unclear: boolean }}  neither when nothing is shaded
 */
export function numberFrom(places) {
  const text = places.map((p) => (p.status === 'single' ? p.choice : p.status === 'blank' ? ' ' : '?')).join('').trim();
  const number = /^\d+$/.test(text) ? text : null;
  return { number, unclear: !!text && !number };
}

/**
 * @param {{ setBoxes: object[], numberBoxes: object[] }} page  a geometry page
 * @param {{ e: number, f: number }} levels  the page's empty and marked fills
 * @returns {{ set: string|null, number: string|null, unclear: boolean }}
 */
export function readTaker(gray, w, h, H, page, levels, refine = true) {
  // The grid is one group for the curl correction; the set's boxes, just above it, move with it.
  const grid = { from: 1, rows: SAMPLING.rowsPerGroup, bubbles: page.numberBoxes };
  const { dx, dy } = (refine && [...refineOffsets(gray, w, h, H, grid).values()][0]) || { dx: 0, dy: 0 };
  const read = (bubbles) => decideRows({ bubbles }, bubbles.map((b) => bubbleFill(gray, w, h, H, b.cx + dx, b.cy + dy, b.r).fill), levels);
  const [set] = read(page.setBoxes);
  return { set: set.status === 'single' ? set.choice : null, ...numberFrom(read(page.numberBoxes)) };
}
