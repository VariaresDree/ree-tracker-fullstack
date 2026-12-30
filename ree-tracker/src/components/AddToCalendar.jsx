// "Add to calendar": opens the learner's own calendar with the event filled in
// (utils/calendar). `event` is that file's event; `file` names the calendar file.
import { Button } from './ui';
import { CalendarDays } from './ui/icons';
import { calendarFile, googleCalendarUrl, takesFile } from '../utils/calendar';
import { downloadBlob } from '../features/exam-export/deliver';

export default function AddToCalendar({ event, file, children = 'Add to calendar', ...rest }) {
  const label = <><CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" /> {children}</>;
  return takesFile()
    ? <Button size="sm" variant="secondary" {...rest} onClick={() => downloadBlob(new Blob([calendarFile(event)], { type: 'text/calendar' }), file)}>{label}</Button>
    : <Button size="sm" variant="secondary" {...rest} as="a" href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">{label}</Button>;
}
