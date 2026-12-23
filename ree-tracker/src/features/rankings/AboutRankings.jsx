// The info button beside the page's title, and the sheet it opens: what the
// page is for, what each list counts, and who can see what.
import { useState } from 'react';
import { Button, Modal } from '../../components/ui';
import { Info, Trophy } from '../../components/ui/icons';
import { RANKED_MIN } from './constants';

const SECTIONS = [
  ['What it’s for', 'To see how you’re doing beside the others, and to have a reason to come back tomorrow. Today and This week start from zero, so anyone can lead them.'],
  ['Today and This week', 'How many questions you got right since midnight, or since Monday (Philippine time). Each question counts once, so repeating an easy one or guessing fast doesn’t help. A tie goes to the better accuracy.'],
  ['Overall', `How ready you are for the board, from 0 to 100. It uses your first answer to each question in the last 6 months, newer ones counting more, with the board’s weights (EE 45%, ESAS 30%, Math 25%). It’s a careful estimate, so a few lucky answers can’t put you on top. You get a place after ${RANKED_MIN} questions.`],
  ['Learner details', 'Tap anyone on a list to see their profile and the numbers behind their place. Yours is in Settings › You.'],
  ['Exams', 'These are private. You see only your own place, on the set in Exams › Assigned, once 3 people have taken it. Your reviewer sees everyone’s.'],
  ['Online and Active today', 'Online means using the app now, and Active today means they’ve studied since midnight. Turn yours off in Settings › Alerts and privacy. That also takes you off the Today list others see.'],
];

export default function AboutRankings() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon" className="touch-target" aria-label="About the leaderboard" title="About the leaderboard" onClick={() => setOpen(true)}>
        <Info size={20} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="About the leaderboard" icon={Trophy} size="md" footer={<Button onClick={() => setOpen(false)}>Got it</Button>}>
        <dl className="flex flex-col gap-4">
          {SECTIONS.map(([term, text]) => (
            <div key={term}>
              <dt className="text-sm font-semibold text-textMain">{term}</dt>
              <dd className="text-sm text-muted2 mt-0.5">{text}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
}
