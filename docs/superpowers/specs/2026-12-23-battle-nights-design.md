# Battle nights

**Status:** waiting for the owner's approval. Nothing is built yet.

Part F of the [improvement list](2026-12-22-improvement-list-and-phases.md), moved up by the owner on 2026-12-23.

## Why

Weekly answers fell from 3,216 (15 learners) to 217 (5 learners). The three biggest battle days had 12 to 15 learners, against 4 to 8 on other busy days. A set time gives the class a reason to come back together.

From the 21 battles played so far: 14 were on a Sunday, the biggest around 9 PM, and all 21 were Math. So the form starts on **Sunday, 9:00 PM, every week**.

## What people see

**Today**, under "Up next" (above it once the lobby opens):

```
Battle night                          in 3 days
Sunday, 27 December, 9:00 PM
Mathematics · 20 questions · 30 min · every week
6 going: Ana, Ben, Carlo and 3 more
[ I'm in ]   Share
```

| When | The card says | Button |
|---|---|---|
| Before | "in 3 days", then "in 2 h 10 min" | I'm in (tap again to undo) |
| 10 minutes before | "The lobby is open. Starts in 8:42" | Join the lobby |
| While it runs | "Started 8 min ago, 22 min left" | Join now |
| After | The next date, if weekly | I'm in |

**The share link** goes to the night's own page, with the same details and buttons. A weekly night keeps one link, so the same message in the group chat works every week.

**The lobby** is today's battle room with a countdown in place of the Start button. At zero, everyone goes into the exam together.

**The results** show "Next battle night: Sunday, 3 January, 9:00 PM" with I'm in. Rematch still works and makes an ordinary battle.

**Exams › Battles** lists the coming nights. An admin also gets **Set a battle night**, **Change** and **Remove**. The form is the Host form plus a date, a time and "Every week".

## Rules

From the outline:

- The lobby opens 10 minutes before. It starts on time with whoever is connected, and needs at least three.
- Everyone gets the same questions, scored and rated as battles are now.
- A late joiner gets the time that's left.

My calls, for the owner to check:

1. **Only an admin sets a night,** because it shows on every learner's Today. Anyone can still host an ordinary battle.
2. **Fewer than three at the start:** the lobby waits up to 10 more minutes and starts, with the full time, when the third player arrives. After that it is called off and says when the next one is.
3. **A late joiner is ranked and rated like everyone else,** and sees the minutes left before joining. Joining closes when the battle ends, which is early if everyone has finished.
4. **"I'm in" is a sign-up, not a ticket.** Anyone can come without it. Names of those going show to the class.
5. **A weekly night avoids last week's questions,** as a rematch does.
6. **Nobody can start a night early,** the admin included. The admin can still remove a player from the lobby.
7. **To skip a week,** the admin changes the date to a later one. The link stays the same. A night can't be changed or removed while its lobby is open or it is running.
8. **The player limit goes from 32 to 40,** so the whole class of 36 fits.

## How

- **Database (additive, with row-level security):** `BattleNight` (settings, first start, weekly or not), `BattleNightSignup` (who, for which date), and `Battle.nightId` and `Battle.scheduledFor`, unique together.
- **Dates are worked out, not stored.** Manila has no clock changes, so a weekly night's next date is the first one plus whole weeks. No job has to roll it forward.
- **The first person to arrive makes the battle.** Opening the lobby asks the server for that date's battle, which wakes it if it is asleep. Two people at once get the same one, by the rule that already gives a battle one rematch.
- **Three things can start it,** and only one succeeds: a timer set when the lobby loads, the check the server already runs every minute, and anyone joining at or after the time. A restart in the lobby loses nothing.
- **The questions stay on the server until the start.** The battle request sends them to a waiting player today; for a night it won't.
- **New screens load when opened,** the Today card included. The first download stays under 700 kB.

## Approaches

- **Make the battle when the first person arrives (picked).** Needs no job, works after the server sleeps, and draws fresh questions each week.
- **Make it when the night is set.** Simpler, but the questions sit there for days, and a weekly night needs a job to make the next one.
- **A scheduled job in Supabase opens and starts it.** Works with nobody there, which isn't needed, and adds a setup step for the owner and one more thing that can run late.

## Not in this change

- **Phone alerts.** No learner has them on, so nothing here relies on one.
- **A night on an assigned exam.** Its questions are fixed, so a weekly one would repeat.
- **Learners setting their own nights,** and attendance records.

## Checks

Tests first: date sums across weeks; the start with 2, 3 and late players; two people arriving at once; a restart in the lobby; a late joiner's time and place; admin-only changes. Then the full suites, lint, build, first-download size and audits, and `FEATURES.md` in the same commit.

**What would show it worked:** players on the first four nights, and answers in those weeks, against 217 answers from 5 learners now.
