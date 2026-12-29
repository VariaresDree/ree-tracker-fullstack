# The end of a battle: places sooner, and a wait worth having

Approved by the owner 2026-12-29 ("Build option 2").

## Why

Read from the 22 finished battles (96 plays), 2026-12-29:

- A player's own score shows at once. The places come 6 to 15 s after the last player finishes, because everyone's
  statistics are saved first.
- In 9 of the 22, the first to finish waited 17 minutes or more for the last.
- Nobody practised while waiting, and 6 of 96 did in the hour after. The screen offers nothing to do.

Battles are where most answers come from, so the wait is the best chance to turn one into more study.

## Approaches

1. **Save faster only.** Fewer queries per sitting: a few seconds off a wait of twenty minutes.
2. **Places first, statistics after, and something to do meanwhile.** Chosen.
3. **Shorter time limits.** No code, but it changes the battles.

## What it does

- **Places about 2 s after the last player finishes.** Answers are graded and saved as now; the places, ratings and answer
  key go out on that. The sitting (statistics, review) is saved right after, four at a time as now, and tried again if it
  fails.
- **While others are still answering,** the results screen says how many have finished, who is still answering, and the time
  the places come at the latest, live. One main button: Today's loop, or ten mixed questions once the loop is done.
- **When the places are ready,** a bar on any screen says so, with the place and a way to see them.
- **Review your answers** may appear a few seconds after the places.

## What stays

Scoring, ratings, time limits, who may see a key and when, and the app's look. No database change. A question from the
running battle never shows in practice (the server already withholds them).

## Goals and limits

- 36 players finishing together: every place shown within about 5 s, rehearsed at the live database's distance.
- Not a new page, not a push message, not a change to what a battle asks.
- A battle must never finish without its sittings being saved in the end: a restart part-way has to pick them up again.
