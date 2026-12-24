# Admin's front page: design

Phase 2 of the approved [list](2026-12-23-library-admin-settings-and-speed.md): C1, C2 and C3. C4 (the learners' table) and C5
(System at a glance) follow in their own pull request.

**Why:** Admin opened on tables of question counts. Whatever was waiting, a report, a learner gone quiet, a job that stopped, sat
behind one of nine tabs, three of them out of sight on a phone.

## What changes

- **Admin opens on what needs you.** One line for each thing waiting, with what it is and a tap to where it's dealt with. What's
  clear isn't listed. When nothing is waiting, it says so.

  | Line | When | Opens |
  |---|---|---|
  | Questions reported | a learner's report is open | Question bank › Reports |
  | Profiles reported | a picture, name or bio was reported | Learners |
  | A job failed or stopped | reminders or tagging | App health |
  | No battle night is set | none is coming | Exams › Battles |
  | Questions, cards or explanations to review | any | their review lists |
  | Signs of a wrong key | the last check found some | Question bank › Fix |
  | Learners gone quiet this week | last answered 7 to 13 days ago | Learners |
  | Errors | any in the last 7 days | App health |

- **Everything else in three groups, all in view:** **Content** (Question bank, Explanations, Formula cards, Handouts, Syllabus),
  **Class** (Learners, Assigned exams) and **System** (AI models, App health).
- **Inside a group, only its own tabs** (five, two and two; they were nine in one row), and a way back to the front page. On a
  phone Content's five still slide sideways, with the next one showing at the edge.
- **The question bank opens on its search.** The totals are one line above it, and the counts by topic come after the questions.
  *Taken back the same day: the owner wants the Question bank overview on top, then the search, then the questions.*

## What stays

Every link: `/admin?tab=questions&view=reports` and the rest open the same screens. `/admin` alone used to open the question bank
and now opens the front page.

## How

`GET /api/admin/needs-you` answers with counts only, no names, from one database query, the unchecked explanations' count (kept until
a question changes, since it reads the whole bank), the battle nights' own list and the jobs' own check. The words and the
order are the app's (`needs.js`).

## Approaches

- **One small endpoint (picked), or asking each screen's own.** Seven existing ones would do it, and most send whole lists: the
  explanations' alone sends 50 in full to say how many there are.
- **Quiet learners: only those who went quiet this week (picked), or all of them.** Eighteen are quiet today, some for a month. The
  ones to reach are the ones who just stopped. The total is on the Learners row.
