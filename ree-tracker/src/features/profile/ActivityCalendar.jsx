// src/features/profile/ActivityCalendar.jsx
//
// Progress › Habits: how many days you studied in each of the last twelve weeks
// (is it a habit?), beside a month whose days can be read one by one. A phone shows one of the two
// at a time (2026-12-29): one under the other they were a screen and a half of the same days.
import { useRef, useState } from 'react';
import { Button, Panel, SegmentedControl } from '../../components/ui';
import { CalendarDays, ChevronLeft, ChevronRight } from '../../components/ui/icons';
import { shortDay, todayManila } from '../../utils/manilaDate';
import { calendarLevel, legendRanges, levelFill } from './calendarLevels';
import { studyWeeks } from './studyWeeks';

const pad = (n) => String(n).padStart(2, '0');
const questions = (n) => `${n} ${n === 1 ? 'question' : 'questions'}`;

// The twelve weeks: a column each, as high as the days studied in it. It was a
// second small calendar of the same days the month beside it shows.
function Weeks({ activityCalendar, today }) {
  const { weeks, studied, days } = studyWeeks(activityCalendar, today);
  const perWeek = weeks.map((week) => ({ from: week[0].date, days: week.filter((d) => d?.count > 0).length }));
  const best = Math.max(...perWeek.map((w) => w.days));
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div>
        <h3 className="text-h3 text-textMain">Days studied each week</h3>
        <p className="mt-1 text-sm text-muted2">You studied on <strong className="font-semibold text-textMain tabular-nums">{studied} of {days} days</strong>{best > 0 && <>. Your best week had <strong className="font-semibold text-textMain tabular-nums">{best}</strong></>}.</p>
      </div>
      <div aria-hidden="true">
        <div className="grid grid-cols-12 gap-1 @sm:gap-2 h-28 @3xl:h-56">
          {perWeek.map((w, i) => (
            <span key={w.from} className="flex flex-col justify-end items-center gap-1.5 min-w-0">
              <span data-week className={`text-xs tabular-nums ${w.days > 0 ? 'font-semibold text-textMain' : 'text-muted2'}`}>{w.days}</span>
              <span
                className={`w-full max-w-9 rounded-[var(--radius-sm)] ${w.days > 0 ? '' : 'bg-surface3'}`}
                style={{ height: `${Math.max(3, (w.days / 7) * 85)}%`, ...(w.days > 0 ? { background: i === 11 ? 'var(--accent)' : levelFill(85) } : {}) }}
              />
            </span>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-xs text-muted2"><span>12 weeks ago</span><span>This week</span></p>
      </div>
      <ol className="sr-only" aria-label="Days studied each week">
        {perWeek.map((w, i) => <li key={w.from}>{i === 11 ? 'This week' : `Week of ${shortDay(w.from)}`}: {w.days} {w.days === 1 ? 'day' : 'days'}</li>)}
      </ol>
    </div>
  );
}

export default function ActivityCalendar({ activityCalendar = {}, targetQuota = 50 }) {
  // Every key in activityCalendar is an Asia/Manila YYYY-MM-DD (that's how the
  // server's ActivityLog and the optimistic mirror both write). The calendar
  // therefore navigates and highlights in MANILA dates too — the old
  // browser-local `new Date()` drifted a day near midnight for non-PH users.
  const manilaToday = todayManila(); // 'YYYY-MM-DD'
  const [tYear, tMonth] = manilaToday.split('-').map(Number);
  const [currentDate, setCurrentDate] = useState(new Date(tYear, tMonth - 1, 1));
  // The day the line under the grid describes, and the grid's one tab stop.
  // The count used to be a hover-only tooltip: nothing on a phone or from the
  // keyboard.
  const [picked, setPicked] = useState(null);
  const [view, setView] = useState('weeks'); // on a phone
  const only = (name) => (view === name ? '' : '@max-3xl:hidden');
  const dayRefs = useRef([]);

  const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));

  const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

  const daysInMonth = getDaysInMonth(currentDate);
  const firstDay = getFirstDayOfMonth(currentDate);
  const blanks = Array(firstDay).fill(null);
  const days = Array.from({length: daysInMonth}, (_, i) => i + 1);

  const atCurrentMonth = currentDate.getMonth() === tMonth - 1 && currentDate.getFullYear() === tYear;
  const monthKey = `${currentDate.getFullYear()}-${pad(currentDate.getMonth() + 1)}`;
  const dateKey = (d) => `${monthKey}-${pad(d)}`;
  const pickedDay = picked?.startsWith(`${monthKey}-`) ? Number(picked.slice(8)) : null;
  const todayDay = atCurrentMonth ? Number(manilaToday.slice(8)) : null;
  const shownDay = pickedDay ?? todayDay;
  const focusDay = shownDay ?? 1;

  const dayLabel = (d) => new Date(currentDate.getFullYear(), currentDate.getMonth(), d)
    .toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const countOf = (d) => Number(activityCalendar[dateKey(d)]) || 0;

  // Arrow keys move a day (up and down a week), Home and End to the month's ends.
  const moveTo = (d) => {
    const next = Math.min(Math.max(1, d), daysInMonth);
    setPicked(dateKey(next));
    dayRefs.current[next]?.focus();
  };
  const onGridKeyDown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) { e.preventDefault(); moveTo(focusDay + step); }
    else if (e.key === 'Home') { e.preventDefault(); moveTo(1); }
    else if (e.key === 'End') { e.preventDefault(); moveTo(daysInMonth); }
  };

  const monthName = `${currentDate.toLocaleString('default', { month: 'long' })} ${currentDate.getFullYear()}`;

  return (
    <Panel
      icon={CalendarDays}
      title="Study calendar"
    >
      <div className="@container flex flex-col gap-5">
      <SegmentedControl
        className="@3xl:hidden" size="sm" fullWidth label="Calendar view" value={view} onChange={setView}
        options={[{ value: 'weeks', label: '12 weeks' }, { value: 'month', label: 'Month' }]}
      />
      <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] @3xl:gap-10 items-start">
      <div className={only('weeks')}><Weeks activityCalendar={activityCalendar} today={manilaToday} /></div>

      <div className={`min-w-0 w-full max-w-sm @3xl:max-w-none ${only('month')}`}>
        <div className="flex items-center justify-between gap-2 mb-2">
          <Button variant="ghost" size="icon" className="touch-target" onClick={prevMonth} aria-label="Previous month">
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
          </Button>
          <h3 className="text-h3 text-textMain">{monthName}</h3>
          <Button variant="ghost" size="icon" className="touch-target" onClick={nextMonth} disabled={atCurrentMonth} aria-label="Next month">
            <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
          </Button>
        </div>
        <div className="grid grid-cols-7 text-center text-micro text-muted2 pb-1" aria-hidden="true">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
        </div>

        {/* One tab stop, arrow keys between days. */}
        <div
          className="grid grid-cols-7 gap-1"
          role="group"
          aria-label={`Questions answered each day, ${monthName}`}
          onKeyDown={onGridKeyDown}
        >
            {blanks.map((_, i) => (
                <div key={`blank-${i}`} aria-hidden="true" />
            ))}
            {days.map(d => {
                const count = countOf(d);
                const level = calendarLevel(count, targetQuota);
                const isToday = d === todayDay;
                const pick = () => setPicked(dateKey(d));

                return (
                    <button
                      key={d}
                      type="button"
                      ref={(el) => { dayRefs.current[d] = el; }}
                      tabIndex={d === focusDay ? 0 : -1}
                      onClick={pick}
                      onFocus={pick}
                      onMouseEnter={pick}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={`${dayLabel(d)}${isToday ? ', today' : ''}: ${questions(count)} answered`}
                      className={`w-full h-11 flex flex-col items-center justify-center leading-tight rounded-[var(--radius-sm)] cursor-pointer transition-colors ${level ? '' : 'bg-surface2/60 text-muted2'} ${isToday ? 'ring-2 ring-[var(--accent)]' : ''}`}
                      style={level ? { background: levelFill(level.share), color: level.ink } : undefined}
                    >
                        <span className="text-xs font-semibold tabular-nums">{d}</span>
                        {count > 0 && <span className="text-micro tabular-nums">{count}</span>}
                    </button>
                );
            })}
        </div>

      {/* The picked day, for touch and keyboard (the hover tooltip reached
          neither). Each day's button names its count for a screen reader, so
          this line is for the eye only. */}
      <p className="mt-3 text-sm text-textMain min-h-5" aria-hidden="true">
        {shownDay
          ? <>{dayLabel(shownDay)}{shownDay === todayDay ? ' (today)' : ''}: {countOf(shownDay) ? `${questions(countOf(shownDay))} answered` : 'no questions answered'}</>
          : <span className="text-muted2">Tap a day to see how many questions you answered.</span>}
      </p>
      </div>
      </div>

      {/* What the month's colours mean, labelled on phones too. */}
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/60 pt-4 text-xs text-muted2 ${only('month')}`}>
        <span className="text-textMain font-medium">Questions a day, against your target of {targetQuota}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-4 rounded-[3px] bg-surface2 border border-border2" />0</span>
        {legendRanges(targetQuota).map(({ level: l, label }) => (
          <span key={l.share} className="inline-flex items-center gap-1.5">
            <span className="size-4 rounded-[3px] border border-border2" style={{ background: levelFill(l.share) }} />
            <span>{label}</span>
          </span>
        ))}
      </div>
      </div>
    </Panel>
  );
}
