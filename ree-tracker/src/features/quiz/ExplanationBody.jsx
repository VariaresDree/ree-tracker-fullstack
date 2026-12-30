// src/features/quiz/ExplanationBody.jsx
//
// A worked explanation, in layers: labelled parts in reading order, with why
// the other options are wrong folded until asked. Old rows written on one line
// get the same layout (structureExplanation, @ree/shared). Text with no labels
// renders as plain paragraphs.
import { useMemo } from 'react';
import { structureExplanation, explanationSections } from '@ree/shared/explanation';
import ReadingMarkdown from '../../components/ReadingMarkdown';
import { Disclosure } from '../../components/ui';
import { repairMath } from '../../utils/repairMath';

const FOLDED = 'Why the others are wrong';

export default function ExplanationBody({ text }) {
  const sections = useMemo(() => explanationSections(structureExplanation(repairMath(text))), [text]);
  return (
    <div className="reading flex flex-col gap-4">
      {sections.map(({ label, body }, i) => {
        if (label === FOLDED) {
          return <Disclosure key={i} title={label}><ReadingMarkdown text={body} /></Disclosure>;
        }
        return (
          <div key={i} className="min-w-0">
            {label && <div className="text-sm font-semibold text-muted2 mb-1">{label}</div>}
            <div className={label === 'Answer' ? 'font-semibold text-textMain' : undefined}>
              <ReadingMarkdown text={body} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
