// src/features/library-home/sections.js
//
// The Library's eight sections, once: the row of tabs in the owner's order
// (2026-11-16), and the front page's three groups.
import { BookOpen, Bookmark, Calculator, Cloud, FileUp, FolderOpen, GraduationCap, LayoutGrid, NotebookPen } from '../../components/ui/icons';

export const ALL = 'all';
export const TABS = [
  { id: ALL, label: 'All', icon: LayoutGrid },
  { id: 'handouts', label: 'Handouts', icon: Cloud },
  { id: 'files', label: 'My files', icon: FolderOpen },
  { id: 'quizzes', label: 'Quizzes', icon: FileUp },
  { id: 'lessons', label: 'Lessons', icon: GraduationCap },
  { id: 'formulas', label: 'Formula cards', icon: BookOpen },
  { id: 'conversion', label: 'Units and tools', icon: Calculator },
  { id: 'notebook', label: 'Notebook', icon: NotebookPen },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark },
];
/** A section's tile on the front page, for the keyboard to return to. */
export const tileId = (id) => `library-tile-${id}`;
const pick = (...ids) => ids.map((id) => TABS.find((t) => t.id === id));

export const GROUPS = [
  { id: 'read', label: 'Read', tone: 'signal', sections: pick('handouts', 'lessons') },
  { id: 'look-up', label: 'Look up', tone: 'accent', sections: pick('formulas', 'conversion') },
  { id: 'yours', label: 'Yours', tone: 'amber', sections: pick('files', 'quizzes', 'notebook', 'bookmarks') },
];

const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * One line for each section. What isn't known yet says what the section is for.
 * @param {{ summary: object|null, fresh: number, files: number|null, quizzes: number|null }} known
 */
export function factsOf({ summary, fresh, files, quizzes }) {
  const s = summary;
  // The summary names only the newest; when all of them are new there may be more.
  const more = s && fresh > 0 && fresh === s.handouts.newest.length && s.handouts.total > fresh ? '+' : '';
  return {
    handouts: s ? `${plural(s.handouts.total, 'file')}${fresh > 0 ? `, ${fresh}${more} new` : ''}` : 'Files your reviewer shares',
    lessons: !s?.lessons.total ? 'Every topic, summed up' : s.lessons.read > 0 ? `${s.lessons.read} of ${s.lessons.total} subtopics read` : `${plural(s.lessons.total, 'subtopic')} to read`,
    formulas: s?.cardsDue > 0 ? `${s.cardsDue} due for review` : 'Formulas and constants',
    conversion: 'Convert, calculate, look up',
    files: files ? `${files} on this device` : 'Keep your own here',
    quizzes: quizzes ? `${quizzes} on this device` : 'Take an imported quiz',
    notebook: s?.notes > 0 ? `${plural(s.notes, 'note')}, and your mistakes` : 'Your mistakes and notes',
    bookmarks: s?.bookmarks > 0 ? `${plural(s.bookmarks, 'question')} saved` : 'Questions you save',
  };
}
