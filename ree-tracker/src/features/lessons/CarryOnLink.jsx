// src/features/lessons/CarryOnLink.jsx
//
// Today's one line about lessons: "Carry on: Nodal Analysis", the subtopic a
// lesson was left on, with how many missed checks wait at its end. From this
// device's bookmark (lessonPlaces), so it asks nothing of the server. Today is
// the boot screen: this must not import a lesson's content or its page.
import { Link } from 'react-router-dom';
import { GraduationCap } from '../../components/ui/icons';
import { carryOn, useLessonPlaces } from './lessonPlaces';

export default function CarryOnLink() {
  const on = carryOn(useLessonPlaces().places);
  if (!on) return null;
  const to = `/library?${new URLSearchParams({ tab: 'lessons', subject: on.subject, topic: on.topic, at: on.id })}`;
  return (
    <Link to={to} className="touch-target inline-flex items-center gap-1.5 min-h-8 min-w-0 max-w-full text-xs text-textMain hover:underline underline-offset-2">
      <GraduationCap size={13} strokeWidth={2} aria-hidden="true" className="shrink-0" />
      <span className="line-clamp-2 break-words">Carry on: {on.name}{on.missed > 0 && ` · ${on.missed} to look at again`}</span>
    </Link>
  );
}
