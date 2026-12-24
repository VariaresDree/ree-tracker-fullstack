# The next list: speed, Library, Admin, Settings and structure

Asked for by the owner on 2026-12-23. **Status: approved** (merged with the list on 2026-12-23, "continue"). Part A's first three rows are done, and phase 1, Settings, is [designed](2026-12-23-settings-pages-design.md) and built.

It rests on a look at every screen on a phone (390 px) and a desktop (1280 px), taken with made-up data, a real build, and
the live database's own counters, read only.

## What the look found

| Finding | Evidence |
|---|---|
| Library made a learner download every tab to read one | 233 kB to open Handouts, 116 kB of it the maths typesetter |
| Settings is one very long page | 7,233 px on a phone, about eight and a half screens; 64 controls |
| Library and Admin hide their own tabs | 8 and 9 tabs. A phone shows four of Library's and three of Admin's; at 1280 px the last ones are still cut off |
| Admin never says what needs the owner | It opens on tables of question counts. The bank's search is about 1,550 px down on a phone |
| Tabs look like different apps | Notebook, Bookmarks and Syllabus have a large serif title, Lessons and Explanation review a small bold one, Handouts and Formula cards none |
| Today asks the server thirteen things to open | Each is small; on one free server they queue |
| The database is healthy | A count of the whole bank takes 38 ms when it's quiet. Slow averages come from the shared free server, not the queries |
| The code is tidy | No unused files; every shortcut is written down |

## A. Speed

| # | Improvement | Size |
|---|---|---|
| A1 | **Each Library tab loads when it's opened.** Opening on Handouts: 233 kB → 24 kB, and 8 kB more for *Your links* under them | Done |
| A2 | **Practice's setup screen doesn't wait for the question screen.** 199 kB → 40 kB; the rest follows while you choose | Done |
| A3 | **One count of the bank shared by everyone** instead of one each time someone opens Lessons or picks a topic for a set | Done |
| A4 | **Today opens at once** on the numbers this device saved, and asks for the rest together. Built this way instead of one request for all: the wait was the other requests starting only after the dashboard answered (1.7 s), and one request would answer as slowly as its slowest part. Timed with a made-up slow server: target 1.8 s → under 0.1 s, what to do next 2.7 s → 1.8 s | S |
| A5 | **Mock board** the same way as Practice. Built: setup loads 87 kB, from 706 kB (the maths renderer, the exam, the battle connection, the AI and the print code came with it) | S |
| A6 | **Room in the first download.** Built: 96.3% of its limit, from 99.7%. Parts of `components/ui` nobody uses at the start load with the page that does | S |

## B. Library

| # | Improvement | Size |
|---|---|---|
| B1 | **A front page that shows everything:** *Continue* (the last handout and lesson), then all eight sections as tiles, each with one useful fact: "3 new", "12 of 214 read", "8 due". In three groups: **Read** (Handouts, Lessons), **Look up** (Formula cards, Units and tools), **Yours** (My files, Quizzes, Notebook, Bookmarks). Old links keep working | M |
| B2 | **One search over the Library:** handouts, lessons, cards, tools and your own notes | M |
| B3 | **The same top on every section:** a title, one line, its main button in one place | S |
| B4 | **Handouts:** a **New** mark on what was added since your last visit, saved-for-offline shown on the row, recent ones first | S |
| B5 | **Empty screens that help:** one small line and the button to start, not a third of the page | S |

## C. Admin

| # | Improvement | Size |
|---|---|---|
| C1 | **A front page: what needs you.** Open reports, explanations and cards waiting, photos reported, learners gone quiet, failed jobs and errors. Each opens where you deal with it, and says so when there's nothing | M |
| C2 | **Three groups, all in view:** **Content** (Question bank, Explanations, Formula cards, Handouts, Syllabus), **Class** (Learners, Assigned exams), **System** (AI models, App health) | S |
| C3 | **Question bank opens on search and the questions,** with the counts in one line above | S |
| C4 | **Learners:** one row each, with last day studied, answers this week, balance across subjects and sets finished; sort by any of them | M |
| C5 | **System in one glance:** a green or red line for each of AI, jobs, versions and errors, details underneath | S |

## D. Settings

| # | Improvement | Size |
|---|---|---|
| D1 | **Short pages instead of one long one.** A list on a phone, a list beside the page on a desktop: **You** (profile, exam plan), **Look**, **Alerts and privacy**, **Offline and storage**, **Your data** (backup, delete), **Sign-in** | M |
| D2 | **Things that aren't settings move out:** achievements and your certificate to Progress, the placement test to Practice, your reports to Library › Notebook. A line in Settings points to each for a while | S |
| D3 | **Save only appears when something changed,** and says it saved | S |

## E. Look and structure

| # | Improvement | Size |
|---|---|---|
| E1 | **One set of titles, buttons and empty screens** across the app, held by a test so it stays | M |
| E2 | **Colour only where it means something:** four counts in four colours don't | S |
| E3 | **Fixed already:** "Subtopics" and "Reports" ran into each other on a phone; a warning in App health ran out of its box; white borders in the question bank; Lessons showed a full green bar before anything was read | Done |
| E4 | **Split the two largest files,** the mock board's engine and the battles' (about 1,000 lines each), before battle nights | M |

## Order I'd build in

| Phase | What | Why there |
|---|---|---|
| 1 | Settings (D) | The worst screen by measurement, and self-contained |
| 2 | Admin (C) | It tells you what needs you, which helps every later phase |
| 3 | Library (B) | The biggest of the three, and its front page is easier once Admin's has settled the pattern |
| 4 | Speed (A4 to A6) | |
| 5 | Look and structure (E) | Last, so it covers the new pages too |

Units and tools' second batch and the moving drawings are already approved and go on beside this.

## The one thing to weigh

[`NEXT_STEPS.md`](../../NEXT_STEPS.md) shows five learners answered anything in the last two weeks. This list makes the app
better for whoever is there. What brings people back is separate: **a way back in** and **the short subject first** are
merged (#463), and so is **battle nights** (#466): an admin sets the first one in Exams › Battles.
