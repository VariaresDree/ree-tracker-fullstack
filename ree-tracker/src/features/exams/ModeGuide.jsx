// src/features/exams/ModeGuide.jsx
//
// The four ways to study, side by side: which one shows answers as you go, which
// is timed, which can lock you out. On the placement result, with the one to
// start with marked, and behind the info button beside the title on Practice and
// Exams, like the Leaderboard's (it was a folded "Which mode do I use?" bar on both).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, CardTitle, cn, Modal } from '../../components/ui';
import { Info } from '../../components/ui/icons';
import { MODES } from './modes';

function ModeList({ start, here, onGo }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {MODES.map((m) => {
        const Icon = m.icon;
        const isStart = m.id === start;
        // The page's own mode is not a link back to the page it's on.
        const isHere = m.id === here;
        const Tag = isHere ? 'div' : Link;
        return (
          <li key={m.id}>
            <Tag
              {...(isHere ? { 'aria-current': 'page' } : { to: m.to, onClick: onGo })}
              className={cn(
                'h-full flex gap-3 p-4 rounded-[var(--radius-lg)] border transition-colors',
                isStart
                  ? 'border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]'
                  : 'border-border bg-surface2/30 hover:bg-surface2',
              )}
            >
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--accent-text)]" />
              <span className="flex flex-col gap-1 min-w-0">
                <span className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-textMain">{m.name}</h3>
                  {isStart && <Badge tone="velocity">Start here</Badge>}
                  {isHere && <Badge>You’re here</Badge>}
                </span>
                <span className="text-xs font-medium text-muted2">{m.when}</span>
                <span className="text-xs text-muted2 leading-relaxed">{m.how}</span>
              </span>
            </Tag>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The placement result's: open on the page, with where to start.
 * @param {{ start?: string, note?: string }} props `start`: the mode to mark "Start here"; `note`: why
 */
export default function ModeGuide({ start, note }) {
  return (
    <section aria-labelledby="mode-guide-heading" className="flex flex-col gap-3">
      <CardTitle id="mode-guide-heading">Ways to study</CardTitle>
      {/* Why "Start here" sits where it does, when it isn't the average
          (startingPlan: a subject under the floor comes first). */}
      {note && <p className="text-sm text-textMain">{note}</p>}
      <ModeList start={start} />
    </section>
  );
}

/** The info button beside the title on Practice and Exams, and the sheet it opens. */
export function AboutModes({ here }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant="ghost" size="icon" className="touch-target" aria-label="Ways to study" title="Ways to study" onClick={() => setOpen(true)}>
        <Info size={20} strokeWidth={1.75} aria-hidden="true" />
      </Button>
      <Modal open={open} onClose={close} title="Ways to study" size="lg" footer={<Button onClick={close}>Got it</Button>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted2">Most days, follow Today and practise. Once a week or so, sit a mock board to check where you stand.</p>
          <ModeList here={here} onGo={close} />
        </div>
      </Modal>
    </>
  );
}
