# Battle nights

**Status:** approved by the owner on 2026-12-23.

Part F of the [improvement list](2026-12-22-improvement-list-and-phases.md), moved up by the owner on 2026-12-23.

## Why

Weekly answers fell from 3,216 (15 learners) to 217 (5 learners). The three biggest battle days had 12 to 15 learners, against 4 to 8 on other busy days. A set time gives the class a reason to come back together.

From the 21 battles played so far: 14 were on a Sunday, the biggest around 9 PM. So the form starts on **Sunday, 9:00 PM, every week**.

All 21 were Math, and so were 96% of the last 30 days' answers (ESAS 2%, EE 2%). On the board, EE is 45%, ESAS 30% and Math 25%. A weekly night repeats its settings, so a Math night would widen that gap. The form therefore starts on a **mix by board weight**: of 20 questions, 9 EE, 6 ESAS and 5 Math. The admin can still pick one subject.

## What people see

**Today**, under "Up next" (above it once the lobby opens):

```
Battle night                          in 3 days
Sunday, 27 December, 9:00 PM
Mixed · 20 questions · 30 min · every week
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

**Exams › Battles** lists the coming nights. An admin also gets **Set a battle night**, **Change** and **Remove**. The form is the Host form plus a date, a time, "Every week", and a **Mixed** format of any length (today's mixed format is always 100 questions).

## Rules

From the outline:

- The lobby opens 10 minutes before. It starts on time with whoever is connected, and needs at least three.
- Everyone gets the same questions, scored and rated as battles are now.
- A late joiner gets the time that's left.

My calls, for the owner to check:

1. **Only an admin sets a night,** because it shows on every learner's Today. Anyone can still host an ordinary battle.
2. **Fewer than three at the start:** the lobby waits up to 10 more minutes and starts, with the full time, when the third player arrives. After that it is called off and says when the next one is.
3. **A late joiner gets a place, but their rating doesn't change.** With less time they would often come last, which costs about 15 points against equal players: a penalty for turning up. This changes "ranked" in the outline for them only. Late means not connected at the start, a phone that locked in the lobby included. They see the minutes left before joining. Joining closes when the battle ends, which is early if everyone has finished.
4. **"I'm in" is a sign-up, not a ticket.** Anyone can come without it. Names of those going show to the class.
5. **A weekly night avoids last week's questions,** as a rematch does.
6. **Nobody can start a night early,** the admin included. The admin can still remove a player from the lobby.
7. **To skip a week,** the admin changes the date to a later one. The link stays the same. A night can't be changed or removed while its lobby is open or it is running.
8. **The player limit goes from 32 to 40** for every battle, so the whole class of 36 fits.
9. **The form starts on the mix by board weight,** as above. Math alone may draw more players at first; the mix is what the board tests.

## How

- **Database (additive, with row-level security):** `BattleNight` (settings, first start, weekly or not), `BattleNightSignup` (who, for which date), and `Battle.nightId` and `Battle.scheduledFor`, unique together.
- **Dates are worked out, not stored.** Manila has no clock changes, so a weekly night's next date is the first one plus whole weeks. No job has to roll it forward.
- **The first person to arrive makes the battle.** Opening the lobby asks the server for that date's battle, which wakes it if it is asleep. Two people at once get the same one, by the rule that already gives a battle one rematch.
- **Two things can start it,** and only one succeeds: a timer set when the lobby loads (tried again if the database fails), and anyone joining at or after the time. A restart in the lobby loses nothing. A start after the scheduled time waits 10 seconds, so a restart at 9:00 doesn't leave whoever reconnects fourth marked late.
- **The questions stay on the server until the start.** The battle request sends them to a waiting player today; for a night, no reply will.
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

Tests first:

- dates across weeks, and two people arriving at once;
- the start with two and with three players, and the third arriving right at the end of the 10-minute wait;
- a phone that locks in the lobby and reconnects just after the start;
- a server restart in the lobby, and one at the start time itself;
- a late joiner's time, place and unchanged rating, and the others' ratings worked out without them;
- no questions in any reply a waiting player gets, over the web or the live connection;
- admin-only changes, and the mix's counts.

Then the full suites, lint, build, first-download size and audits, and `FEATURES.md` in the same commit.

**What would show it worked:** players on the first four nights, and answers in those weeks, against 217 answers from 5 learners now.
