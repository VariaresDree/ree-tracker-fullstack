// src/features/paper-sets/print/AnswerSheet.jsx
//
// The scannable answer sheet, one SVG per page, drawn from
// exam-export/sheetLayout's answerSheetGeometry: the geometry the LaTeX sheet
// draws and the scanner reads back, so the three agree to the hundredth of a
// millimetre. User units are sheet mm (viewBox 0 0 W H, sized W mm by H mm),
// the long edge across. Each answer box carries data-n (item) and data-k (option
// index). Text sizes and strokes are in points; a text's y is its baseline.
import { OMR_SPEC, SHEET_INK, boxStrokes } from '../../exam-export/sheetLayout';
import { logoSvg } from '../../../components/ui/logoGeometry';
import { PaperSheet } from './PaperSheet';
import { qrPath } from './qr';

const MM_PER_PT = 25.4 / 72;
const num = (v) => Number(v.toFixed(3));
const inkOf = (name) => (name ? SHEET_INK[name] : 'none');

function Shape({ s }) {
  const paint = { fill: inkOf(s.fill), stroke: inkOf(s.stroke), strokeWidth: num((s.sw || 0) * MM_PER_PT) };
  if (s.t === 'rect') return <rect x={num(s.x)} y={num(s.y)} width={num(s.w)} height={num(s.h)} {...paint} />;
  if (s.t === 'poly') return <polygon points={s.pts.map(([x, y]) => `${num(x)},${num(y)}`).join(' ')} {...paint} />;
  return <line x1={num(s.x1)} y1={num(s.y1)} x2={num(s.x2)} y2={num(s.y2)} {...paint} />;
}

// The app's mark as a picture of its own, so its ids can't meet the page's. The LaTeX sheet has the name only.
const LOGO = `data:image/svg+xml,${encodeURIComponent(logoSvg({ ink: SHEET_INK.ink }))}`;

const BRACKETS = boxStrokes(OMR_SPEC.box).map(([x1, y1, x2, y2]) => `M${num(x1)} ${num(y1)}L${num(x2)} ${num(y2)}`).join('');

/** One box: its brackets and its letter. `answer`: a question's own, marked with its number and choice. */
function LetterBox({ b, answer = false }) {
  return (
    <g transform={`translate(${num(b.cx)} ${num(b.cy)})`}>
      {answer && <rect x={-b.w / 2} y={-b.h / 2} width={b.w} height={b.h} fill="none" data-n={b.n} data-k={b.k} />}
      <path d={BRACKETS} fill="none" stroke={b.pale ? SHEET_INK.pale : SHEET_INK.ink} strokeWidth={num(0.7 * MM_PER_PT)} strokeLinecap="square" />
      <text x="0" y="0" fontSize={num(6 * MM_PER_PT)} fill={b.pale ? SHEET_INK.pale : SHEET_INK.soft} textAnchor="middle" dominantBaseline="central">{b.letter}</text>
    </g>
  );
}

export function AnswerSheetSvg({ geometry, page, modules }) {
  const { w, h } = geometry;
  const fs = page.fiducialSize;
  const qr = page.qr;
  const qrD = modules ? qrPath(modules, qr.x, qr.y, qr.size) : '';
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={`${w}mm`}
      height={`${h}mm`}
      data-sheet-page={page.index + 1}
      role="img"
      aria-label={`Answer sheet, page ${page.index + 1} of ${page.count}: items ${page.from} to ${page.to}, a row of letter boxes for each`}
      className="ree-answer-svg"
    >
      <rect x="0" y="0" width={w} height={h} fill="#fff" />
      {page.shapes.map((s, i) => <Shape key={`s${i}`} s={s} />)}
      {page.fiducials.map((f, i) => (
        <rect key={`f${i}`} x={num(f.x - fs / 2)} y={num(f.y - fs / 2)} width={fs} height={fs} fill="#000" shapeRendering="crispEdges" />
      ))}
      {page.idCells.filter((c) => c.filled).map((c) => (
        <rect key={`id${c.x}`} x={num(c.x)} y={num(c.y)} width={c.size} height={c.size} fill="#000" shapeRendering="crispEdges" />
      ))}
      {qrD
        ? <path d={qrD} fill="#000" shapeRendering="crispEdges" />
        : modules === false && (
          <g>
            <rect x={qr.x} y={qr.y} width={qr.size} height={qr.size} fill="none" stroke="#000" strokeWidth={0.2} />
            <text x={num(qr.x + qr.size / 2)} y={num(qr.y + qr.size / 2)} fontSize={num(4 * MM_PER_PT)} textAnchor="middle" dominantBaseline="central">{qr.payload}</text>
          </g>
        )}
      <image href={LOGO} x={page.logo.x} y={page.logo.y} width={page.logo.size} height={page.logo.size} />
      {page.text.map((t, i) => (
        <text
          key={`t${i}`}
          x={num(t.x)}
          y={num(t.y)}
          fontSize={num(t.size * MM_PER_PT)}
          fontWeight={t.weight === 'bold' ? 700 : 400}
          fontStyle={t.italic ? 'italic' : undefined}
          textAnchor={t.anchor}
          fill={inkOf(t.color)}
          xmlSpace="preserve"
        >
          {t.str}
        </text>
      ))}
      {page.labels.map((l) => (
        <text key={`n${l.n}`} x={num(l.x)} y={num(l.y)} fontSize={num(8 * MM_PER_PT)} fontWeight={700} textAnchor="end" dominantBaseline="central" fill={l.pale ? SHEET_INK.pale : SHEET_INK.ink}>
          {l.n}
        </text>
      ))}
      {page.boxes.map((b, i) => <LetterBox key={`x${i}`} b={b} />)}
      {page.bubbles.map((b) => <LetterBox key={`b${b.n}-${b.k}`} b={b} answer />)}
    </svg>
  );
}

export function AnswerSheetPages({ geometry, scale, modules }) {
  const size = { w: geometry.w, h: geometry.h };
  return geometry.pages.map((page) => (
    <PaperSheet
      key={`sheet-${page.index}`}
      size={size}
      scale={scale}
      fit={false}
      turned
      label={`Answer sheet, page ${page.index + 1} of ${page.count}`}
    >
      <AnswerSheetSvg geometry={geometry} page={page} modules={modules?.[page.index] ?? null} />
    </PaperSheet>
  ));
}
