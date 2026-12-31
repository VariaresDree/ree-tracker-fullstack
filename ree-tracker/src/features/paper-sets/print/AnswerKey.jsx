// src/features/paper-sets/print/AnswerKey.jsx
//
// The answer key: the letters in blocks of ten, five across, as the answer sheet has them
// ("--*" for an item whose stored answer matches none of its options). Then, when chosen,
// a worked solution per item in two columns, in pieces that flow from one column to the
// next (exam-export/solutionParts; blocks.jsx orders them).
import { stripChoicePrefix } from '@ree/shared';
import LatexRenderer from '../../../components/LatexRenderer';
import { SHORT_LABEL } from '../../exam-export/drawExamPaper';
import { partLabel } from '../paperText';
import { PaperSheet, SheetColumn } from './PaperSheet';
import { PaperChoice, PaperText } from './PaperText';
import { KEY_GAP_MM, practiceText, showsParts } from './layout';

const TEN = 10;
const DASH = '\u2013';
const optionText = (o) => stripChoicePrefix(String(o ?? ''));

export function KeyHead({ draw, setCode }) {
  return (
    <div className="ree-key-head">
      <div className="ree-key-title-row">
        <span className="ree-key-title">ANSWER KEY</span>
        <span className="ree-set-box">{draw.setLabel}</span>
      </div>
      <div>Registered Electrical Engineer Pre-board Examination {DASH} {draw.plan?.title}</div>
      <div>
        {draw.items.length} items. Set code {setCode} {'\u00B7'} Key v{draw.keyVersion}. Score an answer sheet against this key by scanning it.
      </div>
      <div className="ree-practice">{practiceText()}</div>
      {showsParts(draw) && (
        <div className="ree-key-parts">
          {draw.sections.map((s, i) => (
            <div key={s.subject}>{partLabel(i)} {DASH} {s.title}: items {s.from}{DASH}{s.to}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function KeyTable({ items }) {
  const tens = Array.from({ length: Math.ceil(items.length / TEN) }, (_, i) => items.slice(i * TEN, (i + 1) * TEN));
  return (
    <div className="ree-key-table">
      {tens.map((ten) => (
        <div key={ten[0].n} className="ree-key-ten">
          {ten.map((it) => {
            const matched = it.answerIndex >= 0;
            return (
              <div key={it.n} className="ree-key-row" data-n={it.n} data-letter={matched ? it.answerLetter : '-'}>
                <span className="ree-key-n">{it.n}</span>
                {matched ? <b>{it.answerLetter}</b> : <b>--<sup>*</sup></b>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** One labelled part, one step, or the paragraph that carries one on. */
export function SolutionPart({ part }) {
  if (part.n) {
    return (
      <div className="ree-sol-step">
        <b className="ree-sol-n">{part.n}</b>
        <PaperText text={part.md} className="ree-sol-text" />
      </div>
    );
  }
  return (
    <div className={part.label === 'Why the others are wrong' ? 'ree-sol-part ree-sol-others' : 'ree-sol-part'}>
      {part.label && <b className="ree-sol-label">{part.label}.</b>}
      <PaperText text={part.md} className="ree-sol-text" />
    </div>
  );
}

/** A solution's heading: its number, the answer in full and what it is about. `first`: its first part, kept with it. */
export function SolutionHead({ item, first }) {
  const matched = item.answerIndex >= 0;
  const topic = [SHORT_LABEL[item.subject] || item.subject, item.subtopic].filter(Boolean).join(` ${DASH} `);
  return (
    <div className="ree-solution">
      <div className="ree-sol-head">
        <span className="ree-sol-num">{item.n}</span>
        <div>
          {matched
            ? <div className="ree-sol-answer"><b className="ree-sol-letter">{item.answerLetter}</b><PaperChoice text={optionText(item.options[item.answerIndex]) || '\u00A0'} /></div>
            : <div className="ree-sol-answer"><em>The stored answer matches none of the options:</em> <LatexRenderer inline content={optionText(item.answer) || 'none'} /></div>}
          {topic && <div className="ree-sol-topic">{topic}</div>}
        </div>
      </div>
      {first ? <SolutionPart part={first} /> : <div className="ree-sol-part"><em>No worked solution is stored for this item yet.</em></div>}
    </div>
  );
}

export function AnswerKeyPages({ layout, size, scale, footerLeft, render }) {
  const { pages, oversize, heights } = layout;
  return pages.map((page, i) => (
    <PaperSheet
      key={`key-${i}`}
      size={size}
      scale={scale}
      label={`Answer key, page ${i + 1} of ${pages.length}`}
      footer={{ left: footerLeft, right: `Page ${i + 1} of ${pages.length}` }}
    >
      <div className="ree-body ree-body-key">
        {page.top.length > 0 && <SheetColumn keys={page.top} oversize={oversize} heights={heights} render={render} gapMm={KEY_GAP_MM} />}
        {page.cols.length > 0 && (
          <div className="ree-columns">
            {page.cols.map((keys, c) => <SheetColumn key={c} keys={keys} oversize={oversize} heights={heights} render={render} gaps={layout.gaps} />)}
          </div>
        )}
      </div>
    </PaperSheet>
  ));
}
