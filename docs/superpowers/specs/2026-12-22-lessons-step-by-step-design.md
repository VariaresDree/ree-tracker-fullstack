# Phase 3: lessons you work through (2026-12-22)

Part of the [approved list](2026-12-22-improvement-list-and-phases.md), items C1, C2, C3 and C7.

**Why:** Electric Circuits 1 on a phone was one page about 56 screens long, its checks only revealed an answer, and one learner had ever ticked a subtopic.

## What changes

**One subtopic at a time (C1).** A topic opens on its start page: what it's about, **Start** (or **Carry on: Nodal Analysis**), and the contents with their ticks. Then a page per subtopic, with "3 of 15", Back, and **Done, next: Mesh Analysis**, which ticks the one you're leaving. **Skip** goes on without the tick. The last page gathers what's left.

- The page is in the address (`?at=`), so a reload stays there. The device remembers the last one per topic.
- **Read it all on one page** keeps the old layout.
- Today shows one line, "Carry on: Nodal Analysis", after a lesson was left part way.

**Quick check (C2).** At the end of a subtopic with at least three tagged questions: three from the bank, one at a time, marked at once with the solution. Two of three right ticks the subtopic. "Try three more" draws again.

**Check yourself remembers (C3).** After revealing an answer: **Got it** or **Missed it**. Missed ones wait on the topic's last page until you've got them, and Today's line counts them. This stays on the device.

**Counting use (C7).** Admin › Learners shows how many learners ticked how many subtopics in the last 30 days, from ticks already saved. No new tracking.

## Quick checks and your results

Answers given right after reading would make the forecast and rankings look too good, so **they aren't recorded as answers at all**: not in the forecast, ability, rankings, topic results, streak or daily target.

- The questions **missed** are sent to the server (`POST /api/srs/lesson-misses`), which marks them itself and starts a review card for each. They come back in reviews from the next day.
- When such a card is reviewed, that answer isn't a first try: the learner has seen the solution. `firstTries` leaves out a question whose review card is older than every answer to it, which only a lesson can make. Read-only check on 2026-12-22: 0 of 5,072 cards matched, so no score changes.

## Approaches

- **Only misses, as review cards (picked),** or recording the answers with a "lesson" mode. That mode would need leaving out of about ten queries, and one forgotten query would quietly inflate a score.
- **Place kept on the device (picked),** or on the account. The account needs a database change; ticks already follow the learner.

## Limits

No database change. Works offline from the saved questions; misses are sent on reconnect. If the server is older than the app for a few minutes after a deploy, a quick check still works and says nothing about reviews. First download under 700,000 bytes.
