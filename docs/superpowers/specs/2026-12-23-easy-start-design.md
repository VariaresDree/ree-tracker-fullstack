# Today: an easy start after a gap, and the short subject first

Status: approved by the owner on 2026-12-23, both parts.

## Why

Read-only totals of 2026-12-23: 13 learners opened the app in 14 days and 5 answered anything. Seven of the others had
studied before. In the same period 91% of answers were Math and 6% EE, though EE is 45% of the board. The aim is to turn
an open into a first answer.

## What people get

**1. Back after 7 or more days without answering**

- Today leads with **Five quick questions on EE** and one **Start** button, which opens the questions at once.
- One line says why: "EE is 45% of the board but 6% of your answers in your last week of study."
- One line under the button says what is waiting: "Also waiting: 12 reviews and your next plan task, Drill Protection."
- Nothing mentions the gap or a streak.
- With no subject lagging, it is **Five quick questions**, a short mix from across the board exam. (Five questions drawn across
  topics can miss a subject, so the card doesn't promise all three.)
- The rest of Today stays below. The placement test and exam date cards, which now sit above, move under it.
- After the first saved answer, Today is back to normal.

**2. Studying, but the week leans away from the board**

- Today's first suggestion is **Give EE some time**, the 20-question set that is already there, now ahead of today's
  loop. It says why in one line.
- Once 20 questions on that subject are answered that day, today's loop leads again.

## Rules

- **The gap** is counted from the last day with answers (`lastStudyDay`), never from `User.lastActive`. Seven days or
  more, on the Manila calendar. Someone who has never answered keeps the new-account page.
- **The week** is the seven days up to the learner's last answer, so it still means something after a gap. It needs at
  least 20 answers.
- **Far from the board** means a subject has under half its share: EE under 22.5%, ESAS under 15%, Math under 12.5%. With
  two such subjects, the one missing the most board points wins, so 91 / 3 / 6 gives EE, not ESAS. (Today's rule compares
  ratios, which would pick ESAS.)
- With under 20 answers in that week, the five questions fall back to today's all-time rule.
- **What still goes first:** a timed exam left running, and logging a preboard's score on its day.
- **A planned rest day** still leads for someone studying. After a gap, the five questions lead instead.
- The subject already offered isn't offered again lower down.

## How

- `todayActions.js` holds the rules as pure functions: `daysSinceStudy`, `neglectedSubject` and the order in
  `buildTodayActions`.
- The dashboard request already reads all of the learner's answers. It gains one small count, answers by subject in that
  week. No new request and no database change. Until the server is updated, the all-time rule stands in.
- `presets.js` gets `easyStartPreset`: the adaptive set on a subject, or the mixed set, five questions long. Both already
  work offline.

## Approaches

- **Lead card on Today (picked).** One screen, one button, no new component to download.
- **A welcome-back dialog.** One more thing to close before the first answer.
- **Start the five questions by itself on open.** The fewest taps, but it takes over from someone who came to read.

## Checks

Tests first, for the rules and for the panel, with these edges: 6 and exactly 7 days on the Manila calendar; 19 and
exactly 20 answers in the week; a gap with a timed exam left running; a dashboard reply without the new count (an older
server). Phone (375 px) and desktop in dark and light; the first download stays under
its 700 kB budget; `FEATURES.md` in the same commit.
