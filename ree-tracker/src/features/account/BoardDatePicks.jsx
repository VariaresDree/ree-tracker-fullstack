// src/features/account/BoardDatePicks.jsx
//
// The next board dates as buttons, beside every field that asks for the exam
// date. Picking one fills the field; any other date can still be typed.
import { Button } from '../../components/ui';
import { todayManila } from '../../utils/manilaDate';
import { applyLine, boardLabel, upcomingBoards } from './boardDates';

/** @param {{ value: string, onPick: (date: string) => void }} props */
export default function BoardDatePicks({ value, onPick }) {
  const today = todayManila();
  const boards = upcomingBoards(today);
  if (boards.length === 0) return null;
  const apply = applyLine(boards.find((b) => b.date === value), today);
  return (
    <div className="flex flex-col gap-1.5">
      <div role="group" aria-label="REE board dates from PRC" className="flex flex-wrap gap-2">
        {boards.map((b) => (
          <Button key={b.date} type="button" size="sm" variant={value === b.date ? 'primary' : 'secondary'} aria-pressed={value === b.date} onClick={() => onPick(b.date)}>
            {boardLabel(b)}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted2">{apply || 'The REE board dates PRC has published.'}</p>
    </div>
  );
}
