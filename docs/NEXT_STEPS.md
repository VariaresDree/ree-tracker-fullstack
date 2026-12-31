# REE Tracker: where things stand, and what's next

The short list for the next session. The list was rewritten 2026-12-28. [`FEATURES.md`](../FEATURES.md) is the full record of what the
app does. Earlier handoffs (sections 0a to 0n in older notes) are in
[`archive/handoffs-2026-10-to-12.md`](archive/handoffs-2026-10-to-12.md): history, not instructions.

When a round ends, update this page in place and move what is finished to the archive. Don't stack a new handoff on top.

## Where things stand (2026-12-28)

- **Live and healthy:** the server, database, sign-in and all three AI providers answer; every migration is applied; the
  three scheduled jobs are on. On 2026-12-23 no question report was open and nothing waited for review.
- **The current round** is the six phases the owner approved on 2026-12-22
  ([list and reasons](superpowers/specs/2026-12-22-improvement-list-and-phases.md)). Each phase gets a short design, then
  its own pull request.

  | Phase | State |
  |---|---|
  | 1. Navigation and fixes | Merged (#451) |
  | 2. Progress | Merged (#452, #454, #455) |
  | 3. Lessons you work through | Merged (#453) |
  | 4. Profiles and pictures | Merged (#457, #459) |
  | 5. Units and tools | Merged (#461, #467) |
  | 6. Moving drawings | The pilot is built: Algebra and Electric Circuits 1 ([design](superpowers/specs/2026-12-26-moving-drawings-design.md)). Then batches |
  | Moved up | Battle nights: merged and live (#466) ([design](superpowers/specs/2026-12-23-battle-nights-design.md)) |

- **How it is used** (totals only, read again 2026-12-29). **Learners only:** 34 accounts. Figures before this date counted
  the two admin accounts as learners, so don't compare them with these. Always filter on `"User"."role" = 'USER'`.

  | Measure | Figure |
  |---|---|
  | Answers a week | 316 from 6 learners (week of 21 Dec). Before it: 125 from 4, 129 from 6, 2,660 from 13. None yet on 28 and 29 Dec |
  | Learners who have never answered | 11 of 34 |
  | Answers by subject, 14 days | **All 441 were Math.** The board weighs EE 45%, ESAS 30%, Math 25% |
  | Of 19 learners with 30 answers or more | **17 have under 10 in EE, ever, and 17 under 10 in ESAS** |
  | Mock boards ever taken | 27. None had 100 items or more; 16 had under 30; 26 were Math |
  | Assigned sets taken in 30 days | 14 sittings by 13 learners; 586 sets are published |
  | Devices that can get an alert | 0 |
  | Exam date set | 5 |
  | Notes written | 0 |
  | Database | 287 MB of 500 |

  The content is well ahead of the use, and the use is all Math. **The class is on holiday** (the owner, 2026-12-30), so low
  use around now says little about the app.

## What to do next, in order

Ranked by what the figures above say. Size: S is under a day, M is one pull request, L is several.

**A. Passing the board**

| # | Improvement | Why | Size |
|---|---|---|---|
| 1 | **Every loop holds some of each subject.** Built 2026-12-28: at least 3 EE, 2 ESAS and 1 Math a loop, new ones where there is nothing to review. No learner has had one yet: the answers of its first day and a half were the admins' own. Read the shares about 10 January | The loop was made only of questions met before, so a Math learner got Math for ever | Done |
| 2 | **A short mock on the board's weights.** Built 2026-12-29: 20, 30 or 50 questions at the board's pace, leading Exams. Read how many are sat, and finished, about 10 January | Exams led with 300 items; none of learners' 27 sittings had 100, and 26 were Math | Done |
| 3 | **Problem sets and Topics open on the subject most behind.** Built 2026-12-29 ([design](superpowers/specs/2026-12-29-related-formulas-and-first-subject-design.md)), with a line saying why; a subject the learner picks holds until the app is reopened. About 10 January, read the shares again: 0 of 441 answers were EE or ESAS | The first tab decides what gets practised, and it was Math for everyone | Done |
| 4 | **A Mixed set for the Sunday battle.** The owner's setting: Exams › Battles › Change | 2,000 of the month's answers came from battles, all Math | S |

**B. Bringing people back**

| # | Improvement | Why | Size |
|---|---|---|---|
| 5 | **A class note to post,** in Admin › Learners. Built 2026-12-29: written from the last 7 days, to change, then share. See whether it is posted weekly, and whether answers rise the day after | The group chat is the only way to reach the class, and it was written by hand | Done |
| 6 | **Measure battle nights and Today's five over January.** First night: 3 played, 1 of them a learner, and no learner had signed up. Today's five: no learner in its first three days. Compare the next three nights, and finishers a day | Says which of the two to build on | S |
| 7 | **The 11 who never answered:** the reviewer can send each a link to Today's five | A first answer is the step they never took | S |
| 8 | **A push when a scheduled set opens,** and other alerts | Only once someone can be reached: still no device | S |

**C. Screens** (measured on a phone; what each needs is structure, not decoration)

| # | Improvement | Why | Size |
|---|---|---|---|
| 9 | **Assigned sets: one row of filters.** Built 2026-12-29: on a phone, Search and one Filter button; what is picked stays in view as chips. 586 sets are published and learners have ever sat 3 of them, so read again how many are found and sat about 10 January | Five rows of controls stood before the first set | Done |
| 10 | **Progress › Overview: each figure once.** Built 2026-12-29: 2,577 px to 2,269 on a phone, the streak and time per question left to Habits | Two cards gave this week's answers as 167 and 53 | Done |
| 11 | **Progress › Habits, shorter.** Built 2026-12-29: 3,705 px to 2,712 on a phone. The calendar stays: Study plan's shows tasks to come, this one questions answered | It was the longest learner screen; the same days showed three ways, and there were two charts of the fortnight | Done |
| 12 | **Study plan in three steps,** then the tasks first. Built 2026-12-29. Count plans, exam dates and rest days again about 10 January (4, 5 and 0 of 34 learners) | It opened on a disabled button, and today's tasks were 2,000 px down a phone | Done |
| 13 | **Library: every section in view.** Built 2026-12-29: the front page's tiles are the menu below 1,280 px, with All of Library at the top of a section; a computer's row fits all nine | Bookmarks and Notebook were off the end of the row even on a computer. The Library is hardly used: 4 learners have a bookmark, 1 has read a lesson | Done |
| 14 | **Your profile: the closest to earning, not all of them.** Built 2026-12-29: after what is yours, the six nearest with what is left; Show all opens the rest | Titles were 5,832 px down a phone, frames 4,394 | Done |
| 21 | **Printed papers as on board day.** Built 2026-12-29: the answer sheet in PRC's layout (on its side, letter boxes, 100 numbers), read by the same scanner; worked solutions in two flowing columns, 4 pages where they took 10; 21 questions given the picture they point at (applied live the same day). Sheets printed before it must be printed again to scan | The sheet looked nothing like the board's; solutions left half-empty pages; 183 questions printed an empty "Figure not in the question bank" box, and 9 needed one | Done |
| 22 | **Assigned exams on paper.** Built 2026-12-29: **Print** beside Timed, Practice and Battle; a SET B with the choices in another order; the scanner reads the examinee number and set letter; and after your own sheet, the ones you missed to practise. About 10 January, count sets printed from an exam (`PrintedSet.config` mode `assigned`) and sheets scanned: 4 sets and 2 sheets ever before it | 586 exams could only be taken on a screen, and a scanned paper led nowhere | Done |
| 23 | **Lessons and formula cards you can read on a phone.** Built 2026-12-29 ([design](superpowers/specs/2026-12-29-library-reading-text-design.md)): 16px text where it was 13.7px, clear headings, full-size fractions, and formulas and units never cut over two lines, in all 50 lessons. About 10 January, count learners with a subtopic ticked as read (1 before it) | Lesson text was smaller than the buttons under it | Done |
| 24 | **Related formulas under a missed question.** Built 2026-12-29 (same design): one or two, opening in place, picked by shared words and symbols. About 10 January, count formula card reviews (3 ever). Only if they are used: have the AI link each question to its card | 2,275 cards, and learners had ever reviewed 3 of them | Done |
| 26 | **Questions and solutions you can read on a phone.** Built 2026-12-30 ([design](superpowers/specs/2026-12-29-library-reading-text-design.md)): the lessons' reading text everywhere a question is shown, formulas fitted to the screen, and no formula code left in about 1,000 questions that showed some | A wide formula card (Wallis's Formula) showed its code in red on a phone, and the search for others found these | Done |
| 25 | **Fonts from the app itself.** Built 2026-12-30: no request to Google's servers, 24 kB less on a first visit (first paint is no sooner), and the raised digits, ≤, √ and ∠ in the same font as the words or the formulas. With it, a unit no longer parts from its number at the end of a line | A first visit waited on another company's server; √ (in 1,129 questions), ⁻ (755) and ₂ (516) came from whatever font the phone had | Done |
| 27 | **A review sheet per topic, and card study that fits a phone.** Built 2026-12-30: what to remember, formulas and traps of a topic in a third of the length; Show answer and the ratings always in view. After the holidays, about 20 January, count formula card reviews and subtopics read | Studying a card meant scrolling to its ratings every time, and before the board there was only the whole lesson to reread | Done |
| 28 | **Blank items no longer count as answered.** Built 2026-12-30: 437 of learners' 9,304 recorded answers were blanks, over 27 study days. Daily counts from before it drop a little, by that much. Readiness too: a topic is practised only once a question in it is answered | An empty mock filled the daily target, kept the streak and opened Gauntlet tiers | Done |
| 29 | **A daily reminder through the learner's own calendar.** Built 2026-12-31, for phones that can't take a push. It can't be counted from here: ask the class, and watch whether "push service error" in App health is followed by fewer repeats | Every failed reminder sign-up was a phone that couldn't reach Google's push service, 7 tries by 30 December, and there was no other way to be reminded | Done |
| 30 | **Battle night rehearsed again, before 3 January.** Built 2026-12-31: four players, one losing the signal, one closing the app, one late. Every answer was kept and it ended by itself. Fixed: a one-subject battle told its winner "FAILED", and someone coming back was greeted as a late joiner | The next night is on one subject, so everyone would have seen the first | Done |
| 31 | **Formulas line up, everywhere.** Built 2026-12-31 on the owner's request: one rule for cards, choices, solutions, lessons and drills. Owed: a look on the owner's tablet | A choice with two results ran on and broke anywhere, and 6,854 solutions had steps each centred on its own | Done |
| 32 | **Formulas line up on printed papers and in Admin too.** Built 2026-12-31. With it, a rule not to search Supabase's logs for routine checks: 54 searches by Claude sessions in December, nearly all for the owner's other project, whose Log Query allowance this app shares (65 of 100 GB) | Steps were shrunk to fit a line on paper, and item 100 dropped its full stop | Done |
| 20 | **Battles keep how sure you were, and say your place.** Built 2026-12-29: a rating given after the pick never left the phone, so 75% of learners' battle answers were saved as unrated against 6% in mocks. About 10 January, read that share again; it should be near the mocks' | A rating starts review cards and feeds Confidence and Blind spots, and battles are over half the answers. The ones already lost can't be recovered | Done |
| 19 | **Mock and battle results say what to work on.** Built 2026-12-29: the subject that cost the most, one button for its three weakest topics, then the five missed most. About 10 January, see whether a practice session follows a mock | A short mock listed nearly every question missed as a "weak topic" (21 rows, 2,090 px of a phone), and Blind spots claimed a match when nothing had been rated | Done |

**D. Speed, room and accuracy**

| # | Improvement | Why | Size |
|---|---|---|---|
| 15 | **Room in the database.** 287 of 500 MB on 2026-12-29, 123 of it edit history. `history:archive` (a yes or no in the owner's list) frees about 32 MB, not all of it: it keeps each question's last two versions and every AI fix, which grading reads | History grew 28 MB in twelve days of imports and fixes, so there is no hurry | S |
| 16 | **Record a sitting faster.** Built 2026-12-29: 13 trips to the database whatever it covers (one topic took 21, a set across the board 42 to 50), so 2.8 s where it took 5 to 10 | Battle results waited for it, and the short mock and a Mixed battle cover 15 topics or more | Done |
| 17 | **AI writing that waits and tries again** when every free provider is busy. Not now: read 2026-12-29, it last failed on 26 December, once. The hourly answer check's own pace was fixed in #532 and #534 | 13 failed runs in three days before that, from rate limits or timeouts | S |
| 18 | **The two-key pairs** in Admin › Questions to check, then the reworded repeats | A wrong key teaches the wrong thing | S |
| 19 | **Places sooner after a battle, and a wait worth having.** Built 2026-12-29 ([design](superpowers/specs/2026-12-29-battle-while-you-wait-design.md)): the places no longer wait for the statistics, the wait offers Today's loop, and a bar says when the places are ready. On 10 January, read how many answered anything between finishing a battle and its places (0 of 96 plays before) | The first to finish waited 17 minutes or more in 9 of 22 battles, with nothing to do | Done |

**Later:** a second moving drawing for each EE topic, only if learners say they use the ones there (every lesson has one since 2026-12-29);
the 2028 board dates in `features/account/boardDates.js`, about October 2027 (without them the buttons disappear after 3 September 2027);
Classes, when a second review group joins.

**Not worth building on now:** notes (none written), more rewards, more content. They are well ahead of the use.

**An update no longer interrupts** (built 2026-12-30). Over 45 days, learners who opened the app and had it change version within three
minutes went on to answer 6 times in 15, against 114 in 173 otherwise. The first group may have been away longer, so this isn't proof.
Read both again about 20 January, leaving out any tester's account.

**The list being built:** [speed, Library, Admin, Settings and structure](superpowers/specs/2026-12-23-library-admin-settings-and-speed.md),
measured on every screen. Speed: Today opens at once (#483); the mock board and the first download are lighter (#484). The two largest files are split. The list is complete, and every lesson has a moving drawing.
 Phase 1, [Settings in short pages](superpowers/specs/2026-12-23-settings-pages-design.md), is live (#469). Phase 2, Admin, is
built: [its front page](superpowers/specs/2026-12-24-admin-front-page-design.md) (#471), then the learners' table and System at a
glance. The owner wants the Question bank overview on top, before the search. Phase 3,
[Library's front page](superpowers/specs/2026-12-24-library-front-page-design.md), is live (#474); the same top and smaller empty screens (B3, B5)
are phase 5 below.

**Live 2026-12-26:** [five improvements from an audit](superpowers/specs/2026-12-25-five-improvements-design.md) (#490 to #494). After them,
**from opening to answering** (#496 to #498): one first step for a new account, Getting started gone after 30 answers, the exam date in
one tap, a shared link that says what it opens, and AI failures that name their feature. Read just before them, to compare with later
(totals only): 17 of 36 opened the app in 14 days and 6 answered; the 3 accounts made in 30 days never answered (13 of 36 never have);
17 of the 20 learners last here still had Getting started; 0 devices with alerts; no battle night set. These counted the two admin accounts.

**Approved, and complete:** [achievements, rewards and the app's look](superpowers/specs/2026-12-24-achievements-rewards-and-look.md),
with its [art direction](design/rewards/README.md). Phase 1,
[the Achievements tab and badges](superpowers/specs/2026-12-24-achievements-tab-design.md), is live (#475). Phase 2,
[your profile page, with frames, banners and titles](superpowers/specs/2026-12-24-profile-page-and-rewards-design.md), is live (#477). Phase 3,
[where others see them, the new-badge card and badges the reviewer gives](superpowers/specs/2026-12-24-rewards-shown-design.md), is live (#478).
Six more banners and nine more pictures are live too (#479). Phase 4,
[backgrounds, card styles and themes](superpowers/specs/2026-12-24-app-look-design.md), is live (#480). Phase 5,
[one set of titles, buttons and empty screens](superpowers/specs/2026-12-24-one-set-design.md) (B3 and B5 above too), is live (#481).
The plan is complete. After it, [Leaderboard namecards](superpowers/specs/2026-12-25-leaderboard-namecards-design.md): every row wears its learner's banner. Live (#485).
**[Richer rewards](superpowers/specs/2026-12-26-richer-rewards-design.md)** (2026-12-26): the road, 14 more badges, every badge redrawn, and 31 frames,
14 banners, 14 pictures and 56 titles more. Live (#501), as are the moving drawings (#500). Read before it (totals only): 2 of 34 learners held a
badge and nobody wore anything, though 19 more had earned some. So **Today now shows badges never seen, with a look to wear in one tap**.
Read both figures again with the next measurement.

## Owner's list

- [ ] **`NODE_VERSION` = 22** on Render › the backend service › Environment. `render.yaml` now says 22, but a value typed in the
  dashboard wins. Node 20 no longer gets security fixes, and CI already tests on 22.
- [ ] **A phone check** on a real iPhone and a real Android phone: post a profile photo, open a lesson, start a practice set.
- [ ] **Copy the history archive to Drive:** `Documents/ree-history/history-2026-11-11.jsonl.gz` and its `.json`.
- [ ] **Yes or no:** drop the empty `PracticeSet` table (unused since #455).
- [ ] **Yes or no:** run `history:archive`. It would remove 21,604 old versions and 4,756 approved review copies, about 32 MB (287 of 500 MB used, 2026-12-29).
- [ ] **Android push,** if the phone app is still wanted: [`mobile/capacitor-android.md`](mobile/capacitor-android.md).

## Still to check

- **Repeated questions:** 1,262 are merged (2026-12-28) and 990 reworded ones were left. Press **Check the bank** (Admin › Question bank ›
  Fix) after the 2026-12-28 release, then **Merge the sure ones**: about 370 of the 990. The rest name the words that differ, 50 to a page.
- **Two keys:** the first check found 13 pairs; 10 keys were corrected and 2 pairs differ. The last one closes at the next check.
- **Small updates, seen live (#491):** across the six releases #496 to #501, 81 of 481 files changed; one release used to change about 359.
  Compare `/sw.js` before and after a single deploy to finish this.
- **AI failures (#498):** a week after it is live, Admin › App health says which features fail and why. It had 238 with neither.
- **Grouped saves, seen live:** one real practice session's answered count equals its recorded answers (#445).
- **The difficulty scale:** measure it again once ESAS and EE have about 1,000 first tries each. Before running
  `calibrate.js`, note that the forecast and ability would read a calibrated question differently; none is calibrated yet.
- **Mastery already saved** still counts old blanks as wrong until that learner's topics are next rebuilt.
- **Packages:** `npm audit` lists the Firestore part of `firebase` 12 (the app doesn't use Firestore) and Android build
  tools. Clearing them means `firebase` 13, a major version: its own pull request, tested with sign-in and push.

## Rules that hold every round

- One pull request per coherent change, with What / Why / How / Checks / After deploy. The owner merges.
- `FEATURES.md` changes in the same commit as the behaviour it describes.
- Free plans only. New screens load when opened.
- Database changes only add. Production writes need the owner's yes; production checks are read-only.
- **Malformed JSON answers 500 on purpose** (`server.js`): the save queue retries a 500, but sets a 400 aside for the learner.

More tools to add later, and how: [`UNITS_AND_TOOLS.md`](UNITS_AND_TOOLS.md). Older reviews: [`app-review-2026-12.md`](app-review-2026-12.md).

## Known limits and debt

**Shuffled choices**
- **The old-app window.** A battle is tagged as shuffled when it's created, so a player still on a cached older app (before the update toast) sees a different order than their review lists. It closes once the app updates. Practice, mocks, the Gauntlet and the placement test are tagged by the app that showed them, so they're unaffected.
- **Reviews rebuild the order from the live question.** If an admin changes a question's number of choices after a sitting, that sitting's review lists them in a different order than was shown (a battle uses its own snapshot, so only the count matters there). Storing the order per attempt would close this, at the cost of a column.

**Battles**
- **Don't merge or deploy during a battle night** (8:50 to 9:45 PM on Sundays). Nothing is lost if it happens, but everyone is cut off while the server restarts.
- **A battle's statistics are saved after its places** (`services/battle/sittings.js`): about 40 s for the last of 36 people who finish together, about 3 s when they finish apart. Four are recorded at a time, so everyone else using the app still gets a database connection. Each table is read once and written once (`services/telemetrySteps.js`); a new step must keep to that: `tests/integration/recordSitting.dbtest.js` counts the trips.
- **One instance for live rooms.** There is no socket.io Redis adapter.
  - Completion is already safe across instances (a single DB transaction claims it).
  - Live broadcasts are not: running two backend instances needs `@socket.io/redis-adapter` and sticky sessions.
- **Battles that were live when #144 deployed** have no `BattleParticipant` rows. They close with no outcomes, and their players can't rejoin. This is one-off.
- **Spectating:** `GET /api/battles/:id/spectate` exists, but no screen uses it. It's players-only now, like `/replay`. A screen for anyone else watching needs an opt-in first (a "spectators allowed" setting on the battle).
- **Rematch** creates a new lobby with the same settings and tells the old room. There's no invite to a specific person (codes are still shared by hand), and a player who has left the results screen only sees it in Past battles.

**Answer-key exposure**
- A question's key stays closed to a player while it is in a battle they're still in (`services/answerGate.js`). That covers `POST /api/exams/grade`, bookmarks, mistakes, today's loop, `next-item`, the question lists (`GET /api/questions`, `POST /api/questions/review`) and a finished battle's replayed results.
- **Still open:** a non-player can grade any question id, which matters only if one player hands the ids to someone else. An offline pack downloaded before a battle already holds its keys; that's the cost of Practice grading offline.

**List caps (no pagination yet)**
- Mistakes: the newest 300 questions, from the last 5,000 wrong attempts.
- Notes: the newest 1,000.
- Card reviews: every rated card.
- Add cursors if real accounts get near these.

**Formula-card reviews**
- No suspend/bury, no daily cap on new cards, no review history (only the latest schedule is kept).
- Rating happens in study mode, and for up to 8 due cards inside Today's loop.
- **Study plan cards days:** a cards task is ticked off for good once its day's ratings reach the target. Before that, the count it shows comes from each card's *latest* rating, so a card rated again on a later day leaves the earlier day's count.

**Mistakes**
- "Why you miss, by week" counts one cause per question, at its latest miss (`MistakeTag` keeps one cause). A true per-miss trend needs a history table of tags.

**Adaptive set**
- One request per question, fetched while the solution shows. If `next-item` is slow, Next waits on it (with a spinner); after any failure the rest of the set is picked on the device.
- The cognitive-focus filter (Theory / Calculation) doesn't apply to it.

**Focus time**
- Logged blocks can be fixed or deleted from Habits › Recent blocks (the newest ten).
- The subject is fixed per block (switch mid-block and the whole block goes to the new subject).
- It's display only, by design: it never feeds θ or readiness.

**Reminders**
- Push reaches the phone app and, since #261, a browser (Web Push through Firebase; Admin › App health › Push reminders switches it).
- Times are Manila hours. The server sends 04:00–23:00; other hours use the on-device reminder.
- GitHub cron can run 10+ minutes late, and it pauses after 60 days of repo inactivity.

**Code health**
- **Lint ratchet:** **0**. Keep it there; FEATURES.md (Quality gates) lists the patterns that replaced each rule's errors.
- **Boot bundle:** 689 kB of the 700 kB budget (98.5%, 2026-12-23). Measured by source file: it is the app shell, React and sign-in, with no large accidental passenger. Anything new must load when opened; a new eager feature needs room made first.
- **Not done:** memoising `ExamNavigator`'s 100 buttons and `AnswerSheet`'s 400 bubbles. The exam clock no longer re-renders them every second, so they only re-render on an answer; worth it only if a profile on a low-end phone says so.
- **Rate limits:** 300 requests per signed-in learner per 15 minutes (`RATE_LIMIT_USER_MAX`), and a per-address flood guard of 3000 before sign-in (`RATE_LIMIT_GLOBAL_MAX`). Both are in memory, so with two backend instances each counts on its own (as with live battle rooms). One address signed in as several accounts can now send up to 3000 a window where it was 300; the only routes open without sign-in are `/api/config/tos` and the secret-guarded cron route, so that's accepted.

**Tests** (done in the release after #144)
- Signed-in Playwright specs run on the Firebase Auth emulator with the real backend (`ree-tracker/e2e-authed/`, CI "E2E (signed in)"). Add a spec there for each new signed-in flow.
- The two-client battle test lives in `tests/battleTwoClients.test.js`.
- CI applies the migrations to a real Postgres, checks them against `schema.prisma`, and runs `tests/integration/*.dbtest.js` (`npm run test:db`).
- `e2e-authed/screens.spec.ts` opens every screen and tab as a seeded admin and fails on any page error or error screen. Add new routes and tabs to its list.
- **Battle keys and the offline pack:** the question lists and next-item leave out a running battle's questions, but an offline pack downloaded before the battle already holds their keys. That's the cost of Practice grading offline; the battle's time limit is the real guard.

**Phase 2 gate:** axe runs in CI on Today, Habits, Exams, Library › Notebook, Progress › Overview and a running Practice session (WCAG 2.2 AA), plus Today in the ocean theme and on a phone. Lighthouse on signed-in screens is still manual.

## Smaller ideas

- A "where to start" card on Progress, not only Today's action.
- Today's loop could add a due card's topic questions on its own.
- A reminder when a week's focus goal is behind, and a goal per subject.
- Search across notes, and notes on topics.
- PDFs on iOS 16 and older need `Promise.withResolvers`. Worth doing if a learner reports it.
- `/api/rankings/exams` has no cache and `/week` has no cap; tied learners can see ranks that differ by one in the old
  `/api/leaderboard/me`.
- Offline: opening the Assigned list (the service worker's per-user cache would need a new rule, `services/apiCache.js`).

## Where the code lives

**The learning-loop release**
- Rate limits: `ree-tracker-backend/src/middlewares/userRateLimit.js` (called from `authMiddleware`), the address limit in `server.js`.
- Where to start: `forecastPlan` in `ree-tracker/src/features/exams/startingPlan.js`, used by `features/today/{TodayPanel.jsx,todayActions.js}`.
- Cards ↔ questions: `ree-tracker/src/features/reference/{topicCards,useTopicCards,TopicCardsLink,practiseTopics,PractiseTopicsButton}`.
- Focus goal: `src/routes/focusRoutes.js` (`PUT /focus-goal`), `src/services/focusTime.js` (`week`), and `features/analytics/sections/{FocusGoal.jsx,weeklyGoal.js}`.

**Battles**
- Backend: `ree-tracker-backend/src/services/battleLifecycle.js` and its parts in `src/services/battle/`, `src/sockets/battleSocket.js`, `src/routes/battleRoutes.js`, `src/utils/battleLogic.js`.
- Frontend: `ree-tracker/src/features/exams/ActiveBattles.jsx` and `src/hooks/useBattleSocket.js`.
- History, replay and Rematch:
  - backend: `src/services/battleCreate.js`, plus `GET /me/history`, `GET /:id/replay` and `POST /:id/rematch` in `battleRoutes.js`;
  - frontend: `features/exams/{BattleHistory,BattlePicks}.jsx` and `pages/SittingReview.jsx`.

**Onboarding and adaptive practice**
- `features/exams/startingPlan.js` (where to start) and `features/diagnostic/usePlacement.js`.
- `features/onboarding/FirstRunCard.jsx`, `features/analytics/earlyEstimate.js` and `features/today/todayActions.js` (`followPlacement`).
- Adaptive set: `features/active-recall/{adaptiveFallback.js,useReviewSession.js}`, `dbQueries.fetchNextItem`, and `next-item` in `examRoutes.js`.

**Notebook**
- Backend: `src/routes/{mistakeRoutes,noteRoutes}.js`, `src/services/mistakeView.js`.
- Frontend: `ree-tracker/src/features/notebook/*`. The Mistakes mock goes through `features/exams/review/retake.js`; cause trends are `causeWeeks.js` and `CauseTrend.jsx`.
- Shared: `packages/shared/src/notebook.js`.

**Today's loop and the study plan**
- Backend: `src/services/todayLoop.js` (cards with `?cards=1`) and `src/engine/plan.js` (`cardTasks`, the mistake boost).
- Frontend: `features/active-recall/LoopCardStep.jsx` and `features/reference/CardRatingButtons.jsx`.

**Card reviews**
- Backend: `src/routes/cardReviewRoutes.js`.
- Frontend: `ree-tracker/src/features/reference/{useCardReviews,ReferenceStudyMode,ReferenceBrowser}`.
- Shared: `packages/shared/src/srs.js`.

**Focus time**
- Frontend: `ree-tracker/src/utils/pomodoroLogic.js`, `src/hooks/usePomodoroClock.js`, `src/features/analytics/sections/FocusTime.jsx`.
- Backend: `src/routes/focusRoutes.js`, `src/services/focusTime.js`.

**Reminders**
- Backend: `src/services/reminderService.js`, `src/routes/{cronRoutes,reminderRoutes}.js`.
- Frontend: `ree-tracker/src/services/reminderPrefs.js`.
- Shared: `packages/shared/src/reminders.js`.
- Workflow: `.github/workflows/reminders.yml`.

## How to validate a change

The commands are in [`CLAUDE.md`](../CLAUDE.md) › Checks. With a local Postgres you can also run the two suites CI runs against a real database:

```
cd ree-tracker-backend && DATABASE_URL=… npx prisma migrate deploy && DATABASE_URL=… npm run test:db
cd ree-tracker && DATABASE_URL=… npm run e2e:authed   # Firebase Auth emulator + backend + Vite; PW_CHROMIUM_PATH for a local Chromium
```

After pulling a change to `packages/shared`, restart Vite with `--force` (or delete `ree-tracker/node_modules/.vite`): Vite pre-bundles the CommonJS package once and doesn't notice its edits, so a new export reads as "is not a function" in dev. CI starts clean.

New per-user routes go under `/api/user/...`, and owner-scoped writes use `userId: req.user.id`.
