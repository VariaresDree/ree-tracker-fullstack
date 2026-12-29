// src/features/exam-export/texTemplates.js
//
// The LaTeX pieces a paper is built from: one preamble, then the question
// paper, the answer sheet and the answer key as parts of one file. Only
// standard packages: pdflatex on TeX Live 2020 or later, or Overleaf,
// compiles the file as it is.
//
// The answer sheet is not laid out by TeX: every square, box, letter, panel
// and line of text is placed at absolute sheet millimetres from
// answerSheetGeometry (sheetLayout.js), the same geometry the print preview
// draws and the scanner reads, in a TikZ overlay on an otherwise empty page. The
// sheet lies on its side, so it is drawn a quarter turn round on the upright page.
import { escapeText } from './latexEscape';
import { OMR_SPEC, SHEET_INK, boxStrokes, paperSize } from './sheetLayout';
import { PRACTICE_LINE, letterOf } from './paperFormat';

export { PRACTICE_LINE, chooseOptionLayout } from './paperFormat';

// KaTeX accepts these and pdflatex doesn't know them. \providecommand never
// overrides a definition the reader's TeX already has.
const KATEX_SHIMS = [
  '\\providecommand{\\degree}{\\ensuremath{^{\\circ}}}\\providecommand{\\ohm}{\\ensuremath{\\Omega}}\\providecommand{\\micro}{\\ensuremath{\\mu}}',
  '\\providecommand{\\celsius}{\\ensuremath{^{\\circ}\\mathrm{C}}}\\providecommand{\\phase}[1]{\\angle{#1}}',
  '\\providecommand{\\R}{\\mathbb{R}}\\providecommand{\\N}{\\mathbb{N}}\\providecommand{\\Z}{\\mathbb{Z}}',
  '\\providecommand{\\lt}{<}\\providecommand{\\gt}{>}\\providecommand{\\rarr}{\\rightarrow}\\providecommand{\\larr}{\\leftarrow}',
  '\\providecommand{\\Rarr}{\\Rightarrow}\\providecommand{\\lrarr}{\\leftrightarrow}\\providecommand{\\omicron}{o}',
  '\\providecommand{\\mathscr}{\\mathcal}\\providecommand{\\Bbb}{\\mathbb}\\providecommand{\\coloneqq}{\\mathrel{:}=}',
  ...['sech', 'csch', 'arcsec', 'arccsc', 'arccot']
    .map((op) => `\\ifdefined\\${op}\\else\\DeclareMathOperator{\\${op}}{${op}}\\fi`),
];

// The peso sign: a P with two bars through its bowl (no standard T1 glyph).
const PESO = '\\providecommand{\\peso}{\\kern.08em\\makebox[0pt][l]{\\hspace{-.08em}\\rule[1.02ex]{.66em}{.055ex}}'
  + '\\makebox[0pt][l]{\\hspace{-.08em}\\rule[.8ex]{.66em}{.055ex}}P}';

/**
 * Each part numbers its own pages ("Page 2 of 5" on the question paper, then
 * "Page 1 of 1" on the key). \reepart starts a part on a fresh page 1;
 * \reeendpart ends it and records its last page under reelast:<part>, which
 * the footer reads back on the second run. The record is written after the
 * part's last page has shipped, so it can never land on a page of its own.
 */
export const PART_MACROS = [
  '\\newcommand{\\reelast}{}',
  '\\newcommand{\\reepart}[1]{\\clearpage\\setcounter{page}{1}\\renewcommand{\\reelast}{reelast:#1}}',
  '\\makeatletter',
  '\\newcommand{\\reeendpart}[1]{\\clearpage\\immediate\\write\\@auxout{\\string\\newlabel{reelast:#1}{{}{\\the\\numexpr\\value{page}-1\\relax}}}}',
  '\\makeatother',
];

/**
 * The preamble of the one file.
 * @param {{ paper: string, footer: string, shims?: string[], comments?: string[] }} opts
 *   footer: the left footer, already escaped; comments: header comment lines
 */
export function preamble({ paper, footer, shims = [], comments = [] }) {
  const size = paperSize(paper);
  return [
    '\\documentclass[10pt]{article}',
    `% ${PRACTICE_LINE}`,
    ...comments.map((line) => (line ? `% ${line}` : '%')),
    '\\usepackage[T1]{fontenc}',
    '\\IfFileExists{lmodern.sty}{\\usepackage{lmodern}}{}',
    `\\usepackage[${size.geometry},top=14mm,bottom=18mm,left=14mm,right=14mm,footskip=8mm]{geometry}`,
    '\\usepackage{amsmath,amssymb,bm,array,tabularx,longtable,multicol,enumitem,graphicx,xcolor,tikz,fancyhdr}',
    '\\IfFileExists{cancel.sty}{\\usepackage{cancel}}{\\providecommand{\\cancel}[1]{#1}\\providecommand{\\bcancel}[1]{#1}'
      + '\\providecommand{\\xcancel}[1]{#1}\\providecommand{\\cancelto}[2]{#2}}',
    '% KaTeX names',
    ...KATEX_SHIMS,
    PESO,
    ...(shims.length ? ['% Macros the question bank uses that this file has no definition for', ...shims] : []),
    '\\newsavebox{\\fitbox}',
    // A display formula: centred (beside the words, in a solution) when it fits, scaled down when it is a little
    // too wide, and set as a breakable line (it can wrap after + and =) when
    // scaling would make it unreadable.
    '\\newcommand{\\fitside}{c}',
    '\\newcommand{\\fitdisplay}[1]{\\par\\smallskip\\noindent\\sbox{\\fitbox}{$\\displaystyle #1$}%',
    '  \\ifdim\\wd\\fitbox>1.6\\linewidth{\\raggedright$\\displaystyle #1$\\par}%',
    '  \\else\\ifdim\\wd\\fitbox>\\linewidth\\resizebox{\\linewidth}{!}{\\usebox{\\fitbox}}%',
    '  \\else\\makebox[\\linewidth][\\fitside]{\\usebox{\\fitbox}}\\fi\\fi\\par\\smallskip}',
    // The figure box stays with its stem and options (no column break).
    '\\newcommand{\\examfigure}[1]{\\par\\nopagebreak[4]\\smallskip\\noindent\\fbox{\\parbox[c][2.6cm][c]{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}'
      + '{\\centering\\footnotesize #1\\par}}\\par\\nopagebreak[4]\\smallskip}',
    '\\newcommand{\\examsection}[1]{\\par\\medskip\\noindent{\\large\\bfseries #1}\\par\\nopagebreak\\smallskip}',
    // An option: its letter in a fixed box, wrapped lines hang under the text.
    '\\newcommand{\\opt}[2]{\\hangindent=1.85em\\hangafter=1\\noindent\\makebox[1.85em][l]{(#1)}\\ignorespaces#2}',
    '% A solution: its heading and its body',
    ...SOLUTION_MACROS,
    '% The answer sheet: its colours and its letter box',
    ...SHEET_PREAMBLE,
    ...PART_MACROS,
    '\\pagestyle{fancy}\\fancyhf{}\\renewcommand{\\headrulewidth}{0pt}',
    `\\fancyfoot[L]{\\scriptsize\\color{black!60}${footer}}`,
    '\\fancyfoot[R]{\\scriptsize Page \\thepage\\ of \\pageref{\\reelast}}',
    '\\setlength{\\parindent}{0pt}',
    '\\setlength{\\parskip}{0.4ex plus 0.2ex}',
    // Narrow columns: stretch spaces a little rather than run into the margin.
    '\\setlength{\\emergencystretch}{1.5em}',
  ].join('\n');
}

/**
 * The left footer, escaped: "REE Pre-board . EE . SET B . Set code K7P2-9QXA-M3TD"
 * for a saved set, or (no set code) the content id and key version.
 */
export function footerText(draw, setCode = '') {
  const parts = ['REE Pre-board', draw.plan?.code, draw.setLabel];
  if (setCode) parts.push(`Set code ${setCode}`);
  else parts.push(`Set ${draw.setId}`, `Key v${draw.keyVersion}`);
  return parts.filter(Boolean).map((part) => escapeText(part)).join(' \\textperiodcentered{} ');
}

/** The PRC-style masthead of the question paper. */
export function prcHeader({ title, topic, date, duration, setLabel }) {
  return [
    '\\begin{center}',
    '{\\small Republic of the Philippines}\\par',
    '{\\large\\bfseries PROFESSIONAL REGULATION COMMISSION}\\par',
    '{\\small Manila}\\par\\smallskip',
    '{\\bfseries BOARD OF ELECTRICAL ENGINEERING}\\par',
    '{\\small Registered Electrical Engineer Pre-board Examination}\\par\\medskip',
    `{\\Large\\bfseries ${escapeText(title)}}\\par`,
    ...(topic ? [`{\\small Topic: ${escapeText(topic)}}\\par`] : []),
    '\\smallskip',
    `{\\footnotesize\\itshape ${PRACTICE_LINE}}\\par`,
    '\\end{center}',
    '\\vspace{-1ex}',
    '\\noindent\\begin{tabularx}{\\linewidth}{@{}>{\\raggedright\\arraybackslash}X>{\\centering\\arraybackslash}X>{\\raggedleft\\arraybackslash}X@{}}',
    `\\small ${escapeText(date)} & \\small Time allotment: ${escapeText(duration)} & \\fbox{\\large\\bfseries\\strut~${escapeText(setLabel)}~}\\\\`,
    '\\end{tabularx}',
  ].join('\n');
}

/** Name, Application no., Seat no. and Signature lines. */
export function applicantFields(fields = [['Name', 'Application no.'], ['Seat no.', 'Signature']]) {
  const rows = fields.map(([a, b]) => `${a}:~\\hrulefill & ${b ? `${b}:~\\hrulefill` : ''}`);
  return [
    '\\par\\medskip\\noindent\\begin{tabularx}{\\linewidth}{@{}X@{\\hspace{6mm}}X@{}}',
    rows.join(' \\\\[9pt]\n'),
    '\\end{tabularx}',
  ].join('\n');
}

export function instructionsBox(text = 'Choose the one best answer to each question. Shade its box completely on the answer sheet with a No. 2 pencil. Two shaded boxes for one number are marked wrong.') {
  return [
    '\\par\\medskip\\noindent\\fbox{\\parbox{\\dimexpr\\linewidth-2\\fboxsep-2\\fboxrule\\relax}{\\small\\textbf{INSTRUCTIONS.} '
      + `${escapeText(text)}}}`,
    '\\par\\medskip',
  ].join('\n');
}

/** Options (already LaTeX) in the chosen layout (chooseOptionLayout), column-major. */
export function optionsBlock(latexOptions, layout) {
  const n = latexOptions.length;
  if (!n) return '';
  if (layout.cols <= 1) {
    return latexOptions.map((o, i) => `\\opt{${letterOf(i)}}{${o}}`).join('\\par\n');
  }
  const rows = Math.ceil(n / layout.cols);
  const lines = [`{\\setlength{\\tabcolsep}{3pt}\\noindent\\begin{tabularx}{\\linewidth}{@{}*{${layout.cols}}{>{\\raggedright\\arraybackslash}X}@{}}`];
  for (let r = 0; r < rows; r += 1) {
    const cells = [];
    for (let c = 0; c < layout.cols; c += 1) {
      const i = c * rows + r;
      cells.push(i < n ? `\\opt{${letterOf(i)}}{${latexOptions[i]}}` : '');
    }
    lines.push(`${cells.join(' & ')} \\\\`);
  }
  lines.push('\\end{tabularx}\\par}');
  return lines.join('\n');
}

// --- the answer sheet ---------------------------------------------------------

/** A length in mm as TikZ reads it: at most 3 decimals, no trailing zeros. */
export const mm = (v) => String(Number(Number(v).toFixed(3)));

/**
 * The dark modules of a QR matrix ({ size, get(row, col) }) as horizontal
 * runs: [{ row, from, to }] with `to` exclusive. Empty without a matrix.
 */
export function qrModuleRuns(modules) {
  if (!modules || !modules.size || typeof modules.get !== 'function') return [];
  const n = modules.size;
  const runs = [];
  for (let r = 0; r < n; r += 1) {
    let start = -1;
    for (let c = 0; c <= n; c += 1) {
      const dark = c < n && !!modules.get(r, c);
      if (dark && start < 0) start = c;
      if (!dark && start >= 0) {
        runs.push({ row: r, from: start, to: c });
        start = -1;
      }
    }
  }
  return runs;
}

const ANCHOR = { start: 'base west', middle: 'base', end: 'base east' };
const fontOf = (pt, extra = '') => `\\sffamily\\fontsize{${pt}}{${Number((pt * 1.2).toFixed(2))}}\\selectfont${extra}`;
const inkName = (name) => `ree${name}`;

/** The sheet's colours, for the preamble. */
export const SHEET_COLORS = Object.entries(SHEET_INK).map(([name, hex]) => `\\definecolor{${inkName(name)}}{HTML}{${hex.slice(1).toUpperCase()}}`);

const pathOf = (s) => {
  if (s.t === 'rect') return `(${mm(s.x)},${mm(s.y)}) rectangle (${mm(s.x + s.w)},${mm(s.y + s.h)})`;
  if (s.t === 'poly') return `${s.pts.map(([x, y]) => `(${mm(x)},${mm(y)})`).join(' -- ')} -- cycle`;
  return `(${mm(s.x1)},${mm(s.y1)}) -- (${mm(s.x2)},${mm(s.y2)})`;
};

function shapeTikz(s) {
  const opts = [];
  if (s.fill) opts.push(`fill=${inkName(s.fill)}`);
  if (s.stroke) opts.push(`draw=${inkName(s.stroke)}`, `line width=${s.sw}bp`);
  return `\\path[${opts.join(',')}] ${pathOf(s)};`;
}

/** Every box's brackets, relative to its centre: one macro, so a sheet of 500 stays small. */
const BOX_MACRO = `\\newcommand{\\reebox}[4]{\\draw[#1,line width=.7bp] ${boxStrokes(OMR_SPEC.box)
  .map(([x1, y1, x2, y2]) => `($(#2)+(${mm(x1)},${mm(y1)})$) -- ($(#2)+(${mm(x2)},${mm(y2)})$)`).join(' ')};`
  + `\\node[inner sep=0pt,text=#4,font=${fontOf(6)}] at (#2) {#3};}`;
export const SHEET_PREAMBLE = ['\\usetikzlibrary{calc}', ...SHEET_COLORS, BOX_MACRO];

const boxTikz = (b, ctx) => (b.pale
  ? `\\reebox{reepale}{${mm(b.cx)},${mm(b.cy)}}{${escapeText(b.letter, ctx)}}{reepale}`
  : `\\reebox{reeink}{${mm(b.cx)},${mm(b.cy)}}{${escapeText(b.letter, ctx)}}{reesoft}`);

/**
 * One answer-sheet page as a TikZ overlay at absolute sheet mm, drawn from the
 * geometry and nothing else. x runs down the upright page and y from its right edge
 * leftwards, so the sheet's top lies along the page's right side; every node turns
 * with it. The page has no header or footer of its own (\thispagestyle{empty}).
 * @param {object} page  one of answerSheetGeometry(...).pages
 * @param {{ modules?: object|null, ctx?: object }} [opts]
 *   modules: the QR matrix for this page's payload; without one the payload prints as text
 */
export function answerSheetPage(page, { modules = null, ctx } = {}) {
  const lines = [
    `% Answer sheet, page ${page.index + 1} of ${page.count}: sheet mm from its top-left corner, a quarter turn round`,
    '\\thispagestyle{empty}%',
    '\\noindent\\begin{tikzpicture}[remember picture,overlay,x={(0mm,-1mm)},y={(-1mm,0mm)},shift={(current page.north east)},every node/.style={rotate=-90}]',
    '% panels, rules and frames',
    ...page.shapes.map(shapeTikz),
    '% corner squares',
  ];
  const half = page.fiducialSize / 2;
  for (const f of page.fiducials) {
    lines.push(`\\fill (${mm(f.x - half)},${mm(f.y - half)}) rectangle (${mm(f.x + half)},${mm(f.y + half)});`);
  }

  const { qr } = page;
  lines.push('% QR code');
  const runs = qrModuleRuns(modules);
  if (runs.length) {
    const u = qr.size / modules.size;
    for (const run of runs) {
      lines.push(`\\fill (${mm(qr.x + run.from * u)},${mm(qr.y + run.row * u)}) rectangle (${mm(qr.x + run.to * u)},${mm(qr.y + (run.row + 1) * u)});`);
    }
  } else {
    const text = String(qr.payload).split(':').map((s) => escapeText(s, ctx)).join(':\\allowbreak{}');
    lines.push(`\\draw[line width=.4pt] (${mm(qr.x)},${mm(qr.y)}) rectangle (${mm(qr.x + qr.size)},${mm(qr.y + qr.size)});`);
    lines.push(`\\node[align=center,text width=${mm(qr.size - 2)}mm,inner sep=0pt,font=\\fontsize{5}{6}\\selectfont\\ttfamily] at (${mm(qr.x + qr.size / 2)},${mm(qr.y + qr.size / 2)}) {${text}};`);
  }

  lines.push('% words');
  for (const t of page.text) {
    const style = `${t.weight === 'bold' ? '\\bfseries' : ''}${t.italic ? '\\itshape' : ''}`;
    // A line that starts with spaces hangs under the one above it.
    const indent = /^ */.exec(t.str)[0].length;
    const text = `${indent ? `\\hspace*{${Number((indent * 0.278 * t.size).toFixed(2))}bp}` : ''}${escapeText(t.str.trim(), ctx)}`;
    lines.push(`\\node[anchor=${ANCHOR[t.alone ? 'middle' : t.anchor] || ANCHOR.start},inner sep=0pt,text=${inkName(t.color)},font=${fontOf(t.size, style)}] at (${mm(t.alone ?? t.x)},${mm(t.y)}) {${text}};`);
  }

  lines.push('% numbers');
  for (const l of page.labels) {
    lines.push(`\\node[anchor=east,inner sep=0pt,text=${l.pale ? 'reepale' : 'reeink'},font=${fontOf(8, '\\bfseries')}] at (${mm(l.x)},${mm(l.y)}) {${l.n}};`);
  }

  lines.push('% boxes and their letters');
  for (const b of [...page.boxes, ...page.bubbles]) lines.push(boxTikz(b, ctx));

  lines.push('% code strip');
  for (const c of page.idCells) {
    if (c.filled) lines.push(`\\fill (${mm(c.x)},${mm(c.y)}) rectangle (${mm(c.x + c.size)},${mm(c.y + c.size)});`);
  }
  lines.push('\\end{tikzpicture}%', '\\par');
  return lines.join('\n');
}

/**
 * The answer key in blocks of ten, five across, as the answer sheet has them; an item
 * whose stored answer matches no option prints "--*" (keyed in the note below the table).
 */
export function keyTable(items) {
  const tens = Array.from({ length: Math.ceil(items.length / 10) }, (_, i) => items.slice(i * 10, (i + 1) * 10));
  const blocks = tens.map((ten) => [
    '\\begin{tabular}[t]{|@{}>{\\raggedleft\\arraybackslash}p{12mm}@{\\hspace{3mm}}p{12mm}@{}|}\\hline',
    '\\rule{0pt}{2.7ex}%',
    ...ten.map((it) => (it.answerIndex >= 0
      ? `${it.n}. & \\textbf{${it.answerLetter}} \\\\`
      : `${it.n}. & \\textbf{--}\\textsuperscript{*} \\\\`)),
    '\\hline\\end{tabular}',
  ].join('\n'));
  const bands = Array.from({ length: Math.ceil(blocks.length / 5) }, (_, i) => blocks.slice(i * 5, (i + 1) * 5));
  return bands.map((band) => `\\noindent ${band.join('\\hspace{8mm}%\n')}\\par`).join('\n\\medskip\n');
}

/** What the worked solutions are set with, for the preamble. */
export const SOLUTION_MACROS = [
  // number, answer letter, the option, what it is about; the rule and the heading stay with what follows
  '\\newcommand{\\solhead}[4]{\\par\\addvspace{7pt}\\noindent\\rule{\\linewidth}{.4pt}\\par\\nopagebreak\\noindent\\makebox[1.9em][l]{\\normalsize\\bfseries #1}%',
  '  \\parbox[t]{\\dimexpr\\linewidth-1.9em\\relax}{\\raggedright\\setlength{\\fboxsep}{1.5pt}#2#3\\\\[2pt]{\\scriptsize\\color{black!70}#4}}\\par\\nopagebreak}',
  '\\newcommand{\\solletter}[1]{\\fbox{\\makebox[.9em]{\\strut\\bfseries #1}}~~}',
  // No page break between a heading and its body (a list allows one there).
  '\\newenvironment{solbody}{\\csname @beginparpenalty\\endcsname=10000\\begin{list}{}{\\setlength{\\leftmargin}{1.9em}\\setlength{\\topsep}{2pt}\\setlength{\\partopsep}{0pt}'
    + '\\setlength{\\itemsep}{0pt}\\setlength{\\parsep}{2pt}\\setlength{\\listparindent}{0pt}}\\item\\relax\\raggedright}{\\end{list}}',
];

/**
 * One worked solution: its number, the answer in full, what it is about, then its parts
 * ({ label, n, latex }: a labelled part, or a numbered step), or a note that none is stored.
 */
export function solutionBlock(item, { subjectLabel, optionLatex, answerLatex, parts }) {
  const topic = [subjectLabel, item.subtopic].filter(Boolean).map((s) => escapeText(s)).join(' -- ');
  const head = item.answerIndex >= 0
    ? `{\\solletter{${item.answerLetter}}}{\\textbf{${optionLatex}}}`
    : `{\\emph{The stored answer matches none of the options:} }{${answerLatex}}`;
  const lines = [`\\solhead{${item.n}}${head}{${topic}}`, '\\begin{solbody}'];
  let open = false;
  const close = () => {
    if (open) lines.push('\\end{enumerate}');
    open = false;
  };
  for (const part of parts) {
    if (part.n) {
      if (!open) lines.push(`\\begin{enumerate}[label=\\textbf{\\arabic*},leftmargin=1.3em,labelsep=.5em,start=${part.n},nosep]`);
      open = true;
      lines.push(`\\item ${part.latex}`);
      continue;
    }
    close();
    const label = part.label ? `\\textbf{${part.label}.} ` : '';
    lines.push(part.label === 'Why the others are wrong' ? `{\\footnotesize ${label}${part.latex}\\par}` : `${label}${part.latex}\\par`);
  }
  close();
  if (!parts.length) lines.push('\\emph{No worked solution is stored for this item yet.}');
  lines.push('\\end{solbody}');
  return lines.join('\n');
}
