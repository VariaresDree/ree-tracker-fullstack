// src/features/progress/HabitsTab.jsx
//
// Progress › Habits, from what matters most: the last seven days and what to do
// next; the calendar, with how many days you studied each week; then how long
// and how fast you work, beside the hours you do best; then the focus timer.
// Before any answers, one card stands in for those; focus time stays, since the
// timer and its goal work from day one.
import { Grid } from '../../components/ui';
import { CalendarDays } from '../../components/ui/icons';
import ActivityCalendar from '../profile/ActivityCalendar';
import StudyTime from '../analytics/sections/StudyTime';
import FocusTime from '../analytics/sections/FocusTime';
import TimeOfDay from '../analytics/sections/TimeOfDay';
import NothingYet from './NothingYet';
import StudyWeek from './StudyWeek';
import SubjectPace from './SubjectPace';

export default function HabitsTab({ stats, streak, today }) {
  const calendar = stats?.activityCalendar || {};
  if (stats && !Object.values(calendar).some((n) => Number(n) > 0)) {
    return (
      <div className="flex flex-col gap-6">
        <NothingYet
          icon={CalendarDays}
          title="Your study habits show here once you start"
          description="Your calendar, study time, pace and best hours of the day fill in as you practise."
        />
        <FocusTime />
      </div>
    );
  }
  const target = stats?.dailyTarget || 50;
  return (
    <div className="flex flex-col gap-6">
      <StudyWeek activityCalendar={calendar} streak={streak} target={target} today={today} />
      <ActivityCalendar activityCalendar={calendar} targetQuota={target} />
      {/* Each column its own height: stretched to match, a short card was mostly empty. */}
      <Grid kind="pair" gap="lg" className="items-start">
        <div className="flex flex-col gap-6 min-w-0">
          <StudyTime />
          <SubjectPace microTopics={stats?.microTopics} />
        </div>
        <div className="flex flex-col gap-6 min-w-0">
          <TimeOfDay />
          <FocusTime />
        </div>
      </Grid>
    </div>
  );
}
