// src/features/admin/sections.js
//
// Admin's screens, in three groups. `id` is the ?tab= each has always had.
import { Activity, BookOpen, ClipboardList, Cloud, FileText, Library, ListChecks, ShieldCheck, Users } from '../../components/ui/icons';

export const GROUPS = [
  {
    id: 'content', label: 'Content', sections: [
      { id: 'questions', label: 'Question bank', short: 'Questions', icon: Library, about: 'Search, add, review and fix' },
      { id: 'explanations', label: 'Explanation review', short: 'Explanations', icon: ClipboardList, about: 'Check the ones not approved yet' },
      { id: 'references', label: 'Formula cards', short: 'Formula cards', icon: BookOpen, about: 'Review, write and sort cards' },
      { id: 'handouts', label: 'Handouts', short: 'Handouts', icon: Cloud, about: 'Upload files, links and quizzes' },
      { id: 'syllabus', label: 'Syllabus', short: 'Syllabus', icon: ListChecks, about: 'Topics and the board’s items' },
    ],
  },
  {
    id: 'class', label: 'Class', sections: [
      { id: 'learners', label: 'Learners', short: 'Learners', icon: Users, about: 'Who is studying, and their profiles' },
      { id: 'exams', label: 'Assigned exams', short: 'Assigned exams', icon: FileText, about: 'Sets you put together, and results' },
    ],
  },
  {
    id: 'system', label: 'System', sections: [
      { id: 'health', label: 'App health', short: 'App health', icon: ShieldCheck, about: 'Is everything working, and why not' },
      { id: 'ai', label: 'AI models', short: 'AI models', icon: Activity, about: 'Which model answers each feature' },
    ],
  },
];

// What Assigned exams opens over its list (?exam=new, ?results=<id>…). Each has its own
// Back, and the builder's asks before it drops unsaved work.
export const EXAM_SCREENS = ['exam', 'results', 'import', 'proof', 'sections'];

export const groupOf = (section) => GROUPS.find((g) => g.sections.some((s) => s.id === section)) || null;
