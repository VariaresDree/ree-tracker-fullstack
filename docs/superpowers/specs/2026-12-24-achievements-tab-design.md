# Achievements tab and badges: design

Phase 1 of the approved [plan](2026-12-24-achievements-rewards-and-look.md): A and B.

**Why:** five milestones sat at the foot of Progress › Overview. "Seven days in a row" was the easiest habit one, and half the class
has never studied more than two days running. One could also disappear when its figure dropped.

## What changes

- **A sixth tab in Progress, Achievements:**
  1. **Next up:** the three badges closest to their next level, each with a bar, what is left ("7 more right answers") and a tap that
     goes and does it.
  2. **All badges** in four groups. Each has its picture, its level, when it was reached and what the next level needs.
  3. **Your records:** best run of days, most right answers in a day, best mock board.
  4. **The certificate,** moved from Overview, which keeps one line that leads here.
- **Badges are kept.** The server writes down each level when it is first reached; nothing takes it back.

## What is counted

| Badge | Counts | Copper | Silver | Gold | Superconductor |
|---|---|---|---|---|---|
| Mathematics, ESAS, EE (three) | different questions answered right | 25 | 150 | 600 | 2,000 |
| Topics mastered | topics at Mastered | 1 | 5 | 15 | 30 |
| Put right | questions once missed and right since | 5 | 25 | 100 | 300 |
| Days studied | days with an answer | 3 | 10 | 30 | 100 |
| Days in a row | the best run | 3 | 7 | 14 | 30 |
| Balanced weeks | weeks with 10 answers or more in each subject | 1 | 4 | 10 | 20 |
| Mock boards | finished, 20 questions or more; retakes left out | 1 | 5 | 15 | 30 |
| Assigned sets | different sets finished | 1 | 5 | 20 | 60 |
| Battles | finished | 1 | 5 | 20 | 50 |
| Battle nights | joined and finished | 1 | 3 | 8 | 20 |

Single ones: **Placed**, **Pass mark** (a mock of 50 questions or more, passed), **Comeback** (back after a week away), **Good eye**
(a question you reported was fixed), **First lesson**, **Whole topic**.

**Changed from the plan:** "Reviews cleared, by day" isn't recorded anywhere, so Put right takes its place. Different questions are
counted, so answering an easy one again earns nothing.

## How

- One table, `UserBadge` (learner, badge, level, when, seen). Added only.
- `GET /api/user/badges` counts from the records there are, writes down any level newly reached, and sends the lot with names and
  links, so the list lives in one place, on the server. `POST /api/user/badges/seen` clears the **New** marks.
- What a learner did before today counts: the first visit gives what is already earned.
- Pictures are drawn by `scripts/rewards/badges.mjs`, in the art direction, and load only on this tab.

## Approaches

- **Count when the tab is read (picked), or after every answer.** Counting on each save adds work to the busiest request there is, for
  a screen opened now and then. The new-badge card of phase 3 will ask once, at the end of a session.
- **Keep what is reached (picked), or work it out each time.** Worked out, a badge could vanish when a topic slips, which is what the
  milestones did.
