// src/features/exam-export/sheetLayout.js
//
// The answer sheet, worked out once and shared by the print preview
// (paper-sets/print/AnswerSheet.jsx), the LaTeX sheet (buildExamTex.js) and the
// scanner (features/omr), so all three agree.

/** Paper sizes in millimetres, with the geometry option LaTeX needs. */
export const PAPER_SIZES = Object.freeze({
  a4: Object.freeze({ w: 210, h: 297, geometry: 'a4paper', label: 'A4' }),
  letter: Object.freeze({ w: 215.9, h: 279.4, geometry: 'letterpaper', label: 'Letter' }),
  // PH "long bond", 8.5 x 13 in.
  long: Object.freeze({ w: 215.9, h: 330.2, geometry: 'paperwidth=8.5in,paperheight=13in', label: 'Long 8.5 x 13 in' }),
});

export const paperSize = (paper) => PAPER_SIZES[paper] || PAPER_SIZES.a4;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// ---------------------------------------------------------------------------
// The scannable answer sheet (Exams > Paper sets), laid out as the board's own:
// on its side, a hundred numbers in five blocks of twenty with a break at ten, and
// beside each number the boxes A to E. It carries the app's name and its own words,
// and says it isn't PRC's.
//
// One geometry, in millimetres from the top-left corner of the sheet as it is read
// (long edge across), drawn by the print preview (SVG), by the LaTeX file (TikZ), and
// read back by the scanner. Four solid corner squares frame the page; the scanner
// finds them, maps the sheet's millimetres onto the photo through them, and samples
// each box where this says it is. Printer scaling ("fit to page"), unprintable margins
// or another paper size are all absorbed by that mapping.
//
// A 20-cell strip on the bottom edge carries what the scanner needs without a
// QR reader: the paper size the sheet was laid out for, the page number, and
// a 10-bit hash of the set, its option counts and the layout's version (a sheet from
// another set, or printed before the options or the layout changed, is refused). Cell 0
// is always on, cell 1 always off (an upside-down photo can't decode), cell 18 is even
// parity over the data bits, and cell 19 is always on.
//
// Pure, with no imports: the scanner's worker loads it.

/** The sheet as it is read: the paper on its side. */
export const sheetSize = (paper) => {
  const { w, h } = paperSize(paper);
  return { w: h, h: w };
};

export const OMR_SPEC = Object.freeze({
  version: 2, // 1 was an upright sheet with round bubbles
  fiducial: Object.freeze({ size: 7, edge: 8 }),
  content: 18,
  // `r` is what the scanner samples: a disc inside the box, then the paper between boxes.
  box: Object.freeze({ w: 3, h: 4, tick: 0.9, r: 1.85, maxPitch: 5 }),
  blocks: 5,
  blockRows: 20,
  letters: 5, // A to E, as on the board; more only if a question has more
  idStrip: Object.freeze({ cells: 20, size: 3, pitch: 5, x0: 22 }),
  qr: 21,
});

/** The sheet's inks. Blue frames; the letters pale, so a mark stands out from them. */
export const SHEET_INK = Object.freeze({
  black: '#000000', ink: '#1f4e9e', soft: '#7f9acb', pale: '#c3cfe6', white: '#ffffff',
});

const PAPER_CODES = ['a4', 'letter', 'long'];
const QR_PAPER = { a4: 'A4', letter: 'LT', long: 'LG' };

/** The four corner squares' centres in sheet mm: top-left, top-right, bottom-right, bottom-left. */
export function fiducialCentres(paper) {
  const { w, h } = sheetSize(paper);
  const c = OMR_SPEC.fiducial.edge + OMR_SPEC.fiducial.size / 2;
  return [{ x: c, y: c }, { x: w - c, y: c }, { x: w - c, y: h - c }, { x: c, y: h - c }];
}

function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** 10 bits tying a sheet to its set, its option counts and this layout. */
export function layoutHash(printId, optionCounts) {
  return hash32(`v${OMR_SPEC.version}|${printId || ''}|${(optionCounts || []).join('')}`) & 0x3ff;
}

/** The strip's 20 cells: start, guard, paper (2), page index (4), hash (10), parity, stop. */
export function encodeIdBits({ paper, pageIndex, hash }) {
  const p = Math.max(0, PAPER_CODES.indexOf(paper));
  const data = [];
  for (let i = 1; i >= 0; i--) data.push((p >> i) & 1);
  for (let i = 3; i >= 0; i--) data.push((pageIndex >> i) & 1);
  for (let i = 9; i >= 0; i--) data.push((hash >> i) & 1);
  const parity = data.reduce((a, b) => a ^ b, 0);
  return [1, 0, ...data, parity, 1];
}

/** Back from 20 cells, or null when the frame bits or the parity don't hold. */
export function decodeIdBits(bits) {
  if (!bits || bits.length !== OMR_SPEC.idStrip.cells) return null;
  if (bits[0] !== 1 || bits[1] !== 0 || bits[19] !== 1) return null;
  const data = bits.slice(2, 18);
  if (data.reduce((a, b) => a ^ b, 0) !== bits[18]) return null;
  const num = (from, len) => data.slice(from, from + len).reduce((a, b) => (a << 1) | b, 0);
  const paperIndex = num(0, 2);
  if (paperIndex >= PAPER_CODES.length) return null;
  return { paper: PAPER_CODES[paperIndex], pageIndex: num(2, 4), hash: num(6, 10) };
}

/**
 * What the sheet's QR says: the set, the page, the paper and the key version
 * (never the answers). Upper case, so the code stays in alphanumeric mode.
 */
export function qrPayload({ printId, keyVersion, pageIndex, pageCount, paper }) {
  return `REE2:${printId}:P${pageIndex + 1}/${pageCount}:${QR_PAPER[paper] || 'A4'}:K${String(keyVersion || '').toUpperCase()}`;
}

/** The QR payload back, or null when it isn't one of ours. */
export function parseQrPayload(text) {
  const m = /^REE2:([0-9A-HJKMNP-TV-Z]{12}):P(\d+)\/(\d+):(A4|LT|LG):K([0-9A-Z]+)$/.exec(String(text || '').trim());
  if (!m) return null;
  const paper = Object.keys(QR_PAPER).find((k) => QR_PAPER[k] === m[4]);
  return { printId: m[1], pageIndex: Number(m[2]) - 1, pageCount: Number(m[3]), paper, keyVersion: m[5].toLowerCase() };
}


const LETTER = (k) => String.fromCharCode(65 + k);

// The drawing, as plain primitives every renderer can place: { t: 'rect' | 'poly' | 'line' }.
const rect = (x, y, w, h, { fill = null, stroke = null, sw = 0 } = {}) => ({ t: 'rect', x, y, w, h, fill, stroke, sw });
const poly = (pts, { fill = null, stroke = null, sw = 0 } = {}) => ({ t: 'poly', pts, fill, stroke, sw });
const line = (x1, y1, x2, y2, { stroke = 'ink', sw = 0.6 } = {}) => ({ t: 'line', x1, y1, x2, y2, stroke, sw });
const words = (x, y, size, str, { bold = false, italic = false, anchor = 'start', color = 'ink' } = {}) => ({
  x, y, size, weight: bold ? 'bold' : 'normal', italic, anchor, color, str,
});

/**
 * One box, as on the board's sheet: a bracket above and one below, open at the sides.
 * The strokes, as [x1, y1, x2, y2] from its centre; every renderer and the scanner use them.
 */
export function boxStrokes({ w, h, tick }) {
  const x = w / 2;
  const y = h / 2;
  return [-1, 1].flatMap((side) => [
    [-x, side * y, x, side * y],
    [-x, side * y, -x, side * (y - tick)],
    [x, side * y, x, side * (y - tick)],
  ]);
}

// Lines of small print from (x, y) down; a line is a string, or [string, 'bold'].
const paragraph = (x, y, size, step, lines, opts = {}) => lines.map((l, i) => {
  const [str, bold] = Array.isArray(l) ? [l[0], true] : [l, false];
  return words(x, y + i * step, size, str, { ...opts, bold: bold || opts.bold });
});

// A line that must fit `room` mm: smaller type first (never under 5 pt), then cut short.
// About 0.215 mm a letter for each point of bold type, in Arial and in LaTeX's sans.
function fitted(x, y, size, str, room, opts) {
  const width = (pt) => str.length * pt * 0.215;
  const pt = Math.max(5, Math.min(size, Math.floor((size * room * 10) / Math.max(width(size), 1e-6)) / 10));
  const most = Math.floor(room / (pt * 0.215));
  return words(x, y, pt, str.length > most ? `${str.slice(0, most - 1).trimEnd()}…` : str, opts);
}

/** Where the parts of a sheet go, for its size and how many letters a number has. */
function sheetPlan({ w, h }, letters) {
  const x0 = OMR_SPEC.content;
  const x1 = w - OMR_SPEC.content;
  const main = x0 + 32; // left of it, the set code's own strip
  const bottom = h - OMR_SPEC.content;
  const top = 64; // the blocks and the boxes beside them start here
  const blocksX = main + 45;
  const gap = 3.4;
  const blockW = (x1 - 3.4 - blocksX - (OMR_SPEC.blocks - 1) * gap) / OMR_SPEC.blocks;
  const numberCol = 6.6;
  const pitch = Math.min(OMR_SPEC.box.maxPitch, (blockW - numberCol - 0.6) / letters);
  const halfGap = 6;
  // 20 rows, the break at ten and 4 mm above and below.
  const rowPitch = (bottom - 2 - top - 8 - halfGap) / OMR_SPEC.blockRows;
  return { x0, x1, main, bottom, top, blocksX, gap, blockW, numberCol, pitch, halfGap, rowPitch };
}

function drawStrip(P, { setCode, qr }) {
  const { x0, bottom } = P;
  const mid = x0 + 13;
  const code = String(setCode || '').split('-').filter(Boolean);
  return {
    shapes: [
      line(x0 + 29, 8, x0 + 29, bottom, { sw: 1.4 }),
      poly([[mid, 32], [x0 + 26, 41], [x0 + 26, 117], [mid, 108], [x0, 117], [x0, 41]], { stroke: 'ink', sw: 0.9 }),
      rect(x0, 148, 26, 8, { fill: 'ink' }),
      rect(x0, 148, 26, bottom - 148, { stroke: 'ink', sw: 1.2 }),
    ],
    text: [
      ...(code.length ? [words(mid, 11.5, 6, 'SET CODE', { bold: true, anchor: 'middle' })] : []),
      ...code.map((part, i) => words(mid, 17 + i * 5.2, 13, part, { bold: true, anchor: 'middle' })),
      ...paragraph(mid, 48, 7, 4.2, [
        'This is the code', 'of your paper.', 'Check that every', 'page of your', 'questions shows', 'the same one.', 'If a page doesn’t,', 'print the set', 'again.', '',
        '(This is not your', 'examinee number.)',
      ], { anchor: 'middle' }),
      words(mid, 154, 12, 'NOTE', { bold: true, anchor: 'middle', color: 'white' }),
      ...paragraph(mid, 161, 6, 3.7, ['KEEP THE FOUR', 'BLACK SQUARES', 'AND THIS CODE', 'CLEAN. YOUR PHONE', 'READS THE SHEET', 'BY THEM.'], { bold: true, anchor: 'middle' }),
    ],
    qr: { ...qr, x: mid - qr.size / 2, y: 121.5 },
  };
}

function drawMasthead(P, { title, count, from, to, pageCount, practiceLine }) {
  const { main, x1, bottom } = P;
  const mastW = 58;
  const panels = main + mastW;
  const half = (x1 - panels) / 2;
  const small = { size: 6.6, step: 3 };
  const a = panels + 2.6;
  const b = panels + half + 2.6;
  return {
    logo: { x: main + 12, y: 9, size: 10.5 },
    shapes: [
      rect(main, 8, x1 - main, bottom - 8, { stroke: 'ink', sw: 1.6 }),
      rect(main, 28, mastW, 15, { fill: 'ink' }),
      rect(panels, 8, x1 - panels, 6.6, { fill: 'ink' }),
      rect(panels - 0.5, 8, 1, 35, { fill: 'ink' }),
      rect(panels + half - 0.5, 8, 1, 35, { fill: 'ink' }),
      line(main, 43, x1, 43, { sw: 1.6 }),
      // "like this": a box filled as it should be.
      rect(b + 56, 18.7, 1.4, 2.6, { fill: 'black' }),
    ],
    text: [
      // LaTeX has no logo to print, so there the name stands alone, in the middle.
      { ...words(main + 24, 17, 19, 'REE.ai', { bold: true }), alone: main + mastW / 2 },
      words(main + mastW / 2, 22.4, 6.4, 'Registered Electrical Engineer Pre-board', { anchor: 'middle' }),
      fitted(main + mastW / 2, 25.8, 6.4, title, mastW - 3, { bold: true, anchor: 'middle' }),
      words(main + mastW / 2, 34.2, 13, 'EXAMINATION', { anchor: 'middle', color: 'white' }),
      words(main + mastW / 2, 40.2, 13, 'ANSWER SHEET', { anchor: 'middle', color: 'white' }),
      words(panels + (x1 - panels) / 2, 12.8, 10, 'INSTRUCTIONS TO THE EXAMINEE', { bold: true, anchor: 'middle', color: 'white' }),
      words(panels + half / 2, 17.6, 6.6, 'A. NAME, SUBJECT AND SET', { bold: true, anchor: 'middle' }),
      ...paragraph(a, 21, small.size, small.step, [
        '1. Write your name in black ink, and only the subject’s title',
        '    in the subject box.',
        '2. Wrong title? Draw one line through it and write the right one',
        '    beside it. Do not use correction fluid.',
        '3. Shade the letter of your question set, and your examinee',
        '    number if you were given one.',
        ['On board day, follow the instructions on PRC’s own sheet.'],
      ]),
      words(panels + half * 1.5, 17.6, 6.6, 'B. LETTER BOXES', { bold: true, anchor: 'middle' }),
      ...paragraph(b, 21, small.size, small.step, [
        '1. Use a No. 2 pencil. Fill the whole box, like this:',
        '2. Shade one box for each number.',
        ['    TWO SHADED BOXES ARE MARKED WRONG.'],
        '3. Not sure yet? Leave the number blank and go back to it.',
        '4. Avoid erasures: what is left can be read as an answer.',
        '5. Do not fold or crumple this sheet.',
        [`This page: items ${from} to ${to}${pageCount > 1 ? ` of ${count}` : ''}. Stop at number ${to}.`],
      ]),
      words(x1 - 2, bottom + 2.6, 5.4, practiceLine, { italic: true, anchor: 'end' }),
    ],
  };
}

function drawNameBoxes(P) {
  const { main, x1 } = P;
  const x = main + 2;
  const w = x1 - main - 4;
  const dateW = 38;
  return {
    nameBox: { x: x + 34, y: 45.6, w: w - 34 - dateW, h: 8 },
    shapes: [
      rect(x, 45.6, w, 15.8, { stroke: 'ink', sw: 1.2 }),
      line(x, 53.6, x + w, 53.6, { sw: 1 }),
      line(x + w - dateW, 45.6, x + w - dateW, 53.6, { sw: 1 }),
      poly([[x + 28, 46.8], [x + 32.6, 49.6], [x + 28, 52.4]], { fill: 'ink' }),
    ],
    text: [
      words(x + 2, 49.4, 8, 'NAME:', { bold: true }),
      words(x + 2, 52.4, 5.6, '(USE BLACK BALLPEN)'),
      words(x + w - dateW + 2, 50.8, 8, 'DATE:', { bold: true }),
      words(x + 2, 58.9, 8, 'SUBJECT:', { bold: true }),
    ],
  };
}

// The set, the examinee's number and how to mark, as the board's sheet has them. The scanner
// reads the first two (omr/taker.js): the number stands in for a typed name, and a set letter
// that isn't this sheet's means the wrong question paper.
function drawSideBoxes(P) {
  const { main, top, bottom } = P;
  const { w, h } = OMR_SPEC.box;
  const x = main + 2;
  const width = 40;
  const box = (n, k, cx, cy, letter) => ({ n, k, r: OMR_SPEC.box.r, cx, cy, w, h, letter });
  const idX = x + 4;
  const idPitch = 5.4;
  const idTop = top + 22;
  const idRow = (bottom - 2 - 38 - (idTop + 7)) / 10;
  const note = bottom - 2 - 34;
  return {
    setBoxes: [0, 1, 2, 3].map((k) => box(1, k, x + 19 + k * 5.4, top + 9.2, LETTER(k))),
    // `n` is the digit's place, 1 to 6, `k` the digit.
    numberBoxes: Array.from({ length: 60 }, (_, i) => {
      const place = i % 6;
      const digit = Math.floor(i / 6);
      return box(place + 1, digit, idX + idPitch * (place + 0.5), idTop + 7 + idRow * (digit + 0.5), String(digit));
    }),
    shapes: [
      rect(x, top, width, 5.4, { fill: 'ink' }),
      rect(x, top, width, 13, { stroke: 'ink', sw: 0.9 }),
      poly([[x, top + 5.4], [x + 10.5, top + 5.4], [x + 14.5, top + 9.2], [x + 10.5, top + 13], [x, top + 13]], { stroke: 'ink', sw: 0.9 }),
      rect(idX, top + 15, idPitch * 6, 7, { fill: 'ink' }),
      rect(idX, top + 15, idPitch * 6, idTop + 7.6 + idRow * 10 - top - 15, { stroke: 'ink', sw: 0.9 }),
      line(idX, idTop + 6, idX + idPitch * 6, idTop + 6, { sw: 0.9 }),
      ...[1, 2, 3, 4, 5].map((k) => line(idX + idPitch * k, idTop, idX + idPitch * k, idTop + 6, { sw: 0.6 })),
      rect(x, note, width, 5.4, { fill: 'ink' }),
      rect(x, note, width, 34, { stroke: 'ink', sw: 0.9 }),
      rect(x + 27.6, note + 21.4, 1.7, 3.4, { fill: 'black' }),
      line(x + 24.6, note + 27.4, x + 27.8, note + 30.6, { stroke: 'black', sw: 1 }),
      line(x + 27.8, note + 27.4, x + 24.6, note + 30.6, { stroke: 'black', sw: 1 }),
      poly([[x + 30, note + 29], [x + 30.7, note + 28.3], [x + 32.5, note + 28.3], [x + 33.2, note + 29], [x + 32.5, note + 29.7], [x + 30.7, note + 29.7]], { fill: 'black' }),
      line(x + 35.4, note + 30.6, x + 37, note + 27.4, { stroke: 'black', sw: 1 }),
    ],
    text: [
      words(x + width / 2, top + 3.8, 7, 'TEST QUESTION SET BOX', { bold: true, anchor: 'middle', color: 'white' }),
      words(x + 5.6, top + 10.4, 8, 'SET', { bold: true, anchor: 'middle' }),
      words(idX + idPitch * 3, top + 18, 6.6, 'EXAMINEE ID', { bold: true, anchor: 'middle', color: 'white' }),
      words(idX + idPitch * 3, top + 21, 6.6, 'NUMBER', { bold: true, anchor: 'middle', color: 'white' }),
      words(x + width / 2, note + 4, 8, 'IMPORTANT', { bold: true, anchor: 'middle', color: 'white' }),
      ...paragraph(x + width / 2, note + 9.4, 5.6, 3.3, ['DO NOT PRESS TOO HARD', 'USE A NO. 2 PENCIL', 'MAKE THE MARK DARK AND STRAIGHT'], { anchor: 'middle' }),
      words(x + 2.4, note + 24.2, 6, 'MARK LIKE THIS'),
      words(x + 2.4, note + 30, 6, 'NOT LIKE THIS'),
    ],
  };
}

/**
 * The scannable answer sheet, page by page, in sheet mm.
 *
 * @param {{
 *   optionCounts: number[],   // options per item, in item order (2-6)
 *   paper?: 'a4'|'letter'|'long',
 *   printId: string,           // the printed set's id (PRINT_ID_RE)
 *   keyVersion?: string,
 *   meta?: { title?: string, setLabel?: string, practiceLine?: string, setCode?: string },
 * }} input
 * @returns {{ paper, w, h, hash, letters, pages: object[] }} w > h: the sheet on its side. Each page:
 *   { index, count, from, to, rows,
 *     fiducials: [{x,y}] (centres), fiducialSize, idCells: [{ x, y, size, filled }],
 *     qr: { x, y, size, payload }, logo: { x, y, size }, nameBox: { x, y, w, h },
 *     shapes: rect | poly | line, colours naming SHEET_INK, `sw` in points,
 *     text: [{ x, y (baseline), size (pt), weight, italic, anchor, color, str }],
 *     labels: [{ n, x, y, pale }],
 *     bubbles: [{ n, k, letter, cx, cy, r, w, h }],   // what the scanner reads
 *     setBoxes, numberBoxes: as `bubbles`; `n` is the place of a digit of the examinee's number,
 *     boxes: [{ cx, cy, w, h, letter, pale }] }       // the rest printed: those two, and the pale numbers
 */
export function answerSheetGeometry({ optionCounts = [], paper = 'a4', printId = '', keyVersion = '', meta = {} } = {}) {
  const kind = PAPER_CODES.includes(paper) ? paper : 'a4';
  const size = sheetSize(kind);
  const { w, h } = size;
  const count = optionCounts.length;
  const letters = clamp(Math.max(OMR_SPEC.letters, ...optionCounts.map((n) => Math.floor(n) || 0)), OMR_SPEC.letters, 6);
  const P = sheetPlan(size, letters);
  const perPage = OMR_SPEC.blocks * OMR_SPEC.blockRows;
  const pageCount = Math.max(1, Math.ceil(count / perPage));
  const hash = layoutHash(printId, optionCounts);
  const { w: bw, h: bh, r } = OMR_SPEC.box;
  const fs = OMR_SPEC.fiducial.size;
  const setLabel = meta.setLabel || '';
  const setCode = meta.setCode || '';

  const pages = Array.from({ length: pageCount }, (_, index) => {
    const from = index * perPage + 1;
    const to = Math.min(count, from + perPage - 1);
    const strip = drawStrip(P, {
      setCode,
      qr: { size: OMR_SPEC.qr, payload: qrPayload({ printId, keyVersion, pageIndex: index, pageCount, paper: kind }) },
    });
    const mast = drawMasthead(P, { title: meta.title || '', count, from, to, pageCount, practiceLine: meta.practiceLine || '' });
    const name = drawNameBoxes(P);
    const side = drawSideBoxes(P);

    // Five blocks of twenty. The whole sheet is printed, as the board's is; numbers past the
    // last item are pale, and nothing marked there is read.
    const blocks = [];
    const labels = [];
    const bubbles = [];
    const boxes = [...side.setBoxes, ...side.numberBoxes];
    const mid = P.top + 4 + 10 * P.rowPitch + P.halfGap / 2;
    for (let c = 0; c < OMR_SPEC.blocks; c += 1) {
      const x = P.blocksX + c * (P.blockW + P.gap);
      const height = P.bottom - 2 - P.top;
      blocks.push(
        rect(x + 1.3, P.top + 1.3, P.blockW, height, { fill: 'ink' }),
        rect(x, P.top, P.blockW, height, { fill: 'white', stroke: 'ink', sw: 1.2 }),
        line(x, mid, x + P.blockW, mid, { sw: 0.8 }),
      );
      for (let row = 0; row < OMR_SPEC.blockRows; row += 1) {
        const n = from + c * OMR_SPEC.blockRows + row;
        const cy = P.top + 4 + (row + 0.5) * P.rowPitch + (row >= 10 ? P.halfGap : 0);
        const pale = n > count;
        labels.push({ n, x: x + P.numberCol - 0.6, y: cy, pale });
        for (let k = 0; k < letters; k += 1) {
          const cell = { cx: x + P.numberCol + P.pitch * (k + 0.5), cy, w: bw, h: bh, letter: LETTER(k) };
          if (pale) boxes.push({ ...cell, pale });
          else bubbles.push({ n, k, r, ...cell });
        }
      }
    }

    const { size: cell, pitch, x0 } = OMR_SPEC.idStrip;
    const stripY = h - OMR_SPEC.fiducial.edge - fs / 2 - cell / 2;
    const idCells = encodeIdBits({ paper: kind, pageIndex: index, hash })
      .map((b, i) => ({ x: x0 + i * pitch, y: stripY, size: cell, filled: b === 1 }));
    // The bar along the bottom, clear of the strip and the corner square.
    const barX = x0 + OMR_SPEC.idStrip.cells * pitch + 6;
    const bar = [rect(barX, stripY - 1.2, P.x1 - barX, 5.4, { fill: 'ink' })];
    const footer = ['REE.ai PRACTICE ANSWER SHEET', setLabel, `Page ${index + 1} of ${pageCount}`].filter(Boolean).join('  ·  ');

    return {
      index, count: pageCount, from, to, rows: OMR_SPEC.blockRows,
      fiducials: fiducialCentres(kind), fiducialSize: fs, idCells,
      qr: strip.qr, logo: mast.logo, nameBox: name.nameBox,
      shapes: [...mast.shapes, ...strip.shapes, ...name.shapes, ...side.shapes, ...blocks, ...bar],
      text: [
        ...strip.text, ...mast.text, ...name.text, ...side.text,
        words((barX + P.x1) / 2, stripY + 2.6, 7.4, footer, { bold: true, anchor: 'middle', color: 'white' }),
      ].filter((t) => t.str),
      labels, bubbles, boxes, setBoxes: side.setBoxes, numberBoxes: side.numberBoxes,
    };
  });

  return { paper: kind, w, h, hash, letters, pages };
}
