// src/features/progress/StudyWeek.jsx
//
// Progress › Habits, first: how the last seven days went, in words and a circle
// a day, and the next thing to do. Seven days back from today rather than a
// calendar week, so it never opens on a Monday with six empty days to come.
import { Link } from 'react-router-dom';
import { longestStreak } from '@ree/shared';
import { Button, Card } from '../../components/ui';
import { Play } from '../../components/ui/icons';
import { quickReviewPreset } from '../active-recall/presets';
import { calendarLevel, levelFill } from '../profile/calendarLevels';
import { weekFacts } from './habitFacts';

const label = (day, opts) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const longDay = (day) => label(day, { weekday: 'short', month: 'short', day: 'numeric' });
const plural = (n, noun) => `${n.toLocaleString()} ${noun}${n === 1 ? '' : 's'}`;

function comparison({ answered, before }) {
  if (before === 0) return `${plural(answered, 'question')}.`;
  const diff = answered - before;
  return `${plural(answered, 'question')}, ${diff === 0 ? 'the same as' : `${Math.abs(diff).toLocaleString()} ${diff > 0 ? 'more' : 'fewer'} than`} the 7 days before.`;
}

function Figure({ term, children }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted2">{term}</dt>
      <dd className="text-xl font-semibold text-textMain tabular-nums">{children}</dd>
    </div>
  );
}

export default function StudyWeek({ activityCalendar, streak = 0, target = 50, today }) {
  const week = weekFacts(activityCalendar, today);
  const met = week.today >= target;
  const title = week.studied === 0 ? 'No study in the last 7 days' : `You studied on ${week.studied} of the last 7 days`;
  const line = week.studied === 0
    ? `${week.lastDay ? `Your last day was ${longDay(week.lastDay)}. ` : ''}Ten questions is enough to start again.`
    : `${comparison(week)} ${met ? 'Today’s target is done.' : week.today === 0 ? 'Nothing yet today.' : `${plural(target - week.today, 'question')} to today’s target.`}`;

  return (
    <Card as="section" variant="hero" aria-labelledby="study-week-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 id="study-week-title" className="text-h2 text-textMain">{title}</h2>
        <p className="text-sm text-muted2 text-pretty">{line}</p>
      </div>

      <ol aria-label="Questions answered, last 7 days" className="grid grid-cols-7 gap-1 sm:gap-3 max-w-xl">
        {week.days.map((d) => {
          const level = calendarLevel(d.count, target);
          const isToday = d.date === today;
          return (
            <li key={d.date} className="flex flex-col items-center gap-1.5 min-w-0">
              <span className="sr-only">{isToday ? 'Today' : longDay(d.date)}: {d.count > 0 ? plural(d.count, 'question') : 'no questions'}</span>
              <span
                aria-hidden="true"
                className={`size-9 sm:size-11 rounded-full grid place-items-center text-xs sm:text-sm font-semibold tabular-nums ${level ? '' : 'border border-border2 text-muted2'} ${isToday ? 'ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--hero-base,var(--bg-primary))]' : ''}`}
                style={level ? { background: levelFill(level.share), color: level.ink } : undefined}
              >
                {d.count > 0 ? d.count : ''}
              </span>
              <span aria-hidden="true" className={`text-xs ${isToday ? 'font-semibold text-accent-text' : 'text-muted2'}`}>{isToday ? 'Today' : label(d.date, { weekday: 'short' })}</span>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Figure term="Streak now">{plural(streak, 'day')}</Figure>
          <Figure term="Best streak">{plural(Math.max(streak, longestStreak(activityCalendar)), 'day')}</Figure>
          <Figure term="Daily target">{plural(target, 'question')}</Figure>
        </dl>
        {!met && (
          <Button as={Link} to="/practice" state={{ preset: quickReviewPreset(10) }}>
            <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Answer 10 questions
          </Button>
        )}
      </div>
    </Card>
  );
}
