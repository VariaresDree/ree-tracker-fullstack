// src/features/paper-sets/print/blocks.jsx
//
// The documents as ordered blocks: what the measuring pass sizes and the
// pagination packs into columns. Each has a key that stays the same between
// renders, so a re-measure after an edit moves only what changed.
import { partLabel } from '../paperText';
import ItemBlock from './ItemBlock';
import { solutionParts } from '../../exam-export/solutionParts';
import { KeyHead, KeyTable, SolutionHead, SolutionPart } from './AnswerKey';
import { PART_GAP_MM, SOLUTION_GAP_MM, showsParts } from './layout';

const DASH = '\u2013';

/**
 * The question paper's column blocks: Part headings (kept with the item after
 * them) and items. `onEdit` turns each item into an edit button.
 * @returns {{ key: string, node: any, keepWithNext?: boolean }[]}
 */
export function questionPaperBlocks(draw, { onEdit } = {}) {
  const blocks = [];
  const sections = (draw.sections || []).length ? draw.sections : [{ from: 1, to: draw.items.length, title: draw.plan?.title }];
  const parts = showsParts(draw);
  sections.forEach((section, i) => {
    if (parts) {
      blocks.push({
        key: `qp:part:${i}`,
        keepWithNext: true,
        node: <div className="ree-part">{partLabel(i)} {DASH} {section.title} (items {section.from}{DASH}{section.to})</div>,
      });
    }
    draw.items.filter((it) => it.n >= section.from && it.n <= section.to).forEach((item) => {
      blocks.push({ key: `qp:item:${item.n}`, node: <ItemBlock item={item} onEdit={onEdit} /> });
    });
  });
  return blocks;
}

// 100 letters are two bands of ten, half a page: a longer key takes a table for each hundred.
const KEY_TABLE_ITEMS = 100;

/**
 * The answer key's blocks. `top` goes across the page: heading, letters, note.
 * `solutions` fill two columns under it: each solution in pieces, `gapMm` the
 * space above each, its first piece holding the heading.
 */
export function answerKeyBlocks(draw, { solutions, setCode }) {
  const top = [{ key: 'key:head', node: <KeyHead draw={draw} setCode={setCode} /> }];
  for (let i = 0; i < draw.items.length; i += KEY_TABLE_ITEMS) {
    top.push({ key: `key:table:${i}`, node: <KeyTable items={draw.items.slice(i, i + KEY_TABLE_ITEMS)} /> });
  }
  if (draw.items.some((it) => !(it.answerIndex >= 0))) {
    top.push({
      key: 'key:note',
      node: <div className="ree-small"><sup>*</sup>The stored answer matches none of the options. Check the item in the question bank, or edit it here.</div>,
    });
  }
  if (!solutions) return { top, solutions: [] };
  top.push({ key: 'key:solhead', node: <div className="ree-part">Worked solutions</div> });
  const pieces = draw.items.flatMap((item) => {
    const [first, ...rest] = solutionParts(item);
    // data-item: how the preview names the item a formula that doesn't render is in.
    return [
      { key: `key:sol:${item.n}`, gapMm: SOLUTION_GAP_MM, node: <div data-item={item.n}><SolutionHead item={item} first={first} /></div> },
      ...rest.map((part, i) => ({ key: `key:sol:${item.n}:${i + 1}`, gapMm: PART_GAP_MM, node: <div data-item={item.n}><SolutionPart part={part} /></div> })),
    ];
  });
  return { top, solutions: pieces };
}
