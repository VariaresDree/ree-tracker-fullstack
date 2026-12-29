// src/features/admin/home/needs.js
//
// The server's counts (GET /api/admin/needs-you) as lines to act on, the most pressing
// first: what a learner is waiting for, what has stopped working, then what can wait.
// Only what's waiting is a line. Pure.
import { BookOpen, ClipboardList, Clock, Flag, Layers, Library, ShieldAlert, Swords, TriangleAlert, UserMinus, Users } from '../../../components/ui/icons';

const JOBS = { reminders: 'Daily reminders', 'subtopic-tags': 'Subtopic tagging', 'answer-check': 'Answer check' };
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** @returns {Array<{ id: string, icon: object, title: string, detail: string, to: string, urgent?: boolean }>} */
export function needsOf({ counts: c, jobs }) {
  return [
    c.reports > 0 && { id: 'reports', urgent: true, icon: Flag, title: `${plural(c.reports, 'question')} reported by learners`, detail: 'They see what you decide.', to: '/admin?tab=questions&view=reports' },
    c.profiles > 0 && { id: 'profiles', urgent: true, icon: Users, title: `${plural(c.profiles, 'profile')} reported`, detail: 'A picture, a name or a bio.', to: '/admin?tab=learners&view=profiles' },
    ...(jobs || []).map((j) => ({
      id: `job-${j.job}`, urgent: true, icon: Clock,
      title: j.state === 'failed' ? `${JOBS[j.job] || j.job} failed last time` : `${JOBS[j.job] || j.job} hasn’t run on time`,
      detail: 'It should run by itself. See when it last did.', to: '/admin?tab=health',
    })),
    c.nights === 0 && { id: 'night', icon: Swords, title: 'No battle night is set', detail: 'Pick a day and time, then share its link with the class.', to: '/exams?tab=battles' },
    c.newlyQuiet > 0 && { id: 'quiet', icon: UserMinus, title: `${plural(c.newlyQuiet, 'learner')} went quiet this week`, detail: 'No answer for 7 days or more. A message now reaches them early.', to: '/admin?tab=learners&show=quiet' },
    c.questions > 0 && { id: 'questions', icon: Library, title: `${plural(c.questions, 'new question')} to review`, detail: 'Learners get them once you approve.', to: '/admin?tab=questions&view=review' },
    c.explanations > 0 && { id: 'explanations', icon: ClipboardList, title: `${plural(c.explanations, 'explanation')} to review`, detail: 'Written by the AI or imported, not checked yet.', to: '/admin?tab=explanations' },
    c.cards > 0 && { id: 'cards', icon: BookOpen, title: `${plural(c.cards, 'formula card')} to review`, detail: 'New cards and rewrites.', to: '/admin?tab=references' },
    c.keyChecks > 0 && { id: 'keys', icon: TriangleAlert, title: `${plural(c.keyChecks, 'sign')} of a wrong key`, detail: 'Questions the last check wants you to look at.', to: '/admin?tab=questions&view=fix' },
    c.repeats > 0 && { id: 'repeats', icon: Layers, title: `${plural(c.repeats, 'question')} in the bank twice`, detail: 'Keep one copy of each, so learners don’t meet it again.', to: '/admin?tab=questions&view=fix' },
    c.errors > 0 && { id: 'errors', icon: ShieldAlert, title: `${plural(c.errors, 'kind')} of error in the last 7 days`, detail: 'What the app or the server ran into.', to: '/admin?tab=health' },
  ].filter(Boolean);
}

/** What waits inside each screen, for the number on its row. */
export function waitingIn({ counts: c, jobs }) {
  return {
    questions: { n: c.reports + c.questions + c.keyChecks, what: 'waiting' },
    explanations: { n: c.explanations, what: 'waiting' },
    references: { n: c.cards, what: 'waiting' },
    learners: { n: c.profiles + c.newlyQuiet, what: 'to look at' },
    health: { n: (jobs?.length || 0) + c.errors, what: 'to look at' },
  };
}
