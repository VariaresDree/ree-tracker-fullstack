// src/features/rankings/HowRankingsWork.jsx
//
// The "How rankings work" link under the tabs and the dialog it opens.
import { useState } from 'react';
import { Button, Modal } from '../../components/ui';

const SECTIONS = [
  ['Overall', "Your first answer to each question in the last 6 months, newer answers counting more, scored per subject and combined with the board's weights (EE 45%, ESAS 30%, Math 25%). Repeats don't count. To be fair to small samples we rank by a careful estimate, so a few lucky answers can't put you on top. Each subject score on a row is that careful estimate too, so Overall is about their weighted average. You get a rank after 100 questions."],
  ['This week', 'Answers since Monday, then accuracy.'],
  ['Exams', "Each person's first timed try of a set: score, then time. You see a set's ranking once you've sat it, or once it closes."],
  ['Online', "A green dot means online now; 'active today' means they studied today. Turn yours off in Account › Privacy."],
];

export default function HowRankingsWork() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" className="pointer-coarse:min-h-11 self-start" onClick={() => setOpen(true)}>
        How rankings work
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="How rankings work" size="md"
        footer={<Button onClick={() => setOpen(false)}>Close</Button>}>
        <dl className="flex flex-col gap-3">
          {SECTIONS.map(([term, text]) => (
            <div key={term}>
              <dt className="text-sm font-semibold text-textMain">{term}</dt>
              <dd className="text-sm text-muted2">{text}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
}
