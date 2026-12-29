// src/features/study-plan/RestDays.jsx
//
// The days of the week with no plan tasks: step 3 of the study plan
// (StudyPlanGenerator). Saved as they are tapped, queued offline (usePlanCalendar).
import toast from 'react-hot-toast';
import { Button } from '../../components/ui';
import { Check } from '../../components/ui/icons';
import { WEEKDAY_LONG, WEEKDAY_SHORT } from './keyDateLabels';
import { listed } from '../progress/habitFacts';

/** @param {{ calendar: ReturnType<import('./usePlanCalendar').usePlanCalendar>, onChanged?: () => void }} props */
export default function RestDays({ calendar, onChanged }) {
  const { restWeekdays } = calendar.prefs;
  const toggle = async (day) => {
    const next = restWeekdays.includes(day) ? restWeekdays.filter((d) => d !== day) : [...restWeekdays, day].sort((a, b) => a - b);
    if (next.length > 6) { toast.error('Leave at least one day a week to study.'); return; }
    try {
      const result = await calendar.savePrefs({ restWeekdays: next });
      if (result === 'queued') toast(navigator.onLine ? 'Saved. It syncs in a moment.' : 'Saved on this device. It syncs when you’re back online.');
      onChanged?.();
    } catch (err) {
      toast.error(err?.message ? `Couldn’t save your rest days: ${err.message}` : 'Couldn’t save your rest days. Try again.');
    }
  };
  return (
    <>
      <div role="group" aria-label="Rest days each week" className="flex flex-wrap gap-1.5">
        {WEEKDAY_SHORT.map((label, day) => {
          const on = restWeekdays.includes(day);
          return (
            <Button key={label} type="button" size="sm" variant={on ? 'outline' : 'secondary'} aria-pressed={on} aria-label={WEEKDAY_LONG[day]} onClick={() => toggle(day)}>
              {on && <Check size={14} strokeWidth={2} aria-hidden="true" />}
              {label}
            </Button>
          );
        })}
      </div>
      <p className="text-xs text-muted2">
        {restWeekdays.length === 0 ? 'None yet. The plan leaves the days you pick free.' : `No plan tasks on ${listed(restWeekdays.map((d) => WEEKDAY_LONG[d]))}.`}
      </p>
    </>
  );
}
