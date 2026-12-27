# REE Tracker: where things stand, and what's next

The short list for the next session. Rewritten 2026-12-23. [`FEATURES.md`](../FEATURES.md) is the full record of what the
app does. Earlier handoffs (sections 0a to 0n in older notes) are in
[`archive/handoffs-2026-10-to-12.md`](archive/handoffs-2026-10-to-12.md): history, not instructions.

When a round ends, update this page in place and move what is finished to the archive. Don't stack a new handoff on top.

## Where things stand (2026-12-23)

- **Live and healthy:** the server, database, sign-in and all three AI providers answer; every migration is applied; the
  three scheduled jobs are on. No question report is open, and nothing waits for review.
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

- **How it is used** (totals only, read 2026-12-23):

  | Measure | Figure |
  |---|---|
  | Answers a week | 3,216 (week of 30 Nov, 15 learners), 527 (7 Dec, 6), 217 (14 Dec, 5) |
  | Opened the app in 14 days | 13 of 36 learners |
  | ...and answered something | 5. Seven of the others had studied before |
  | Learners on battle days | 12 to 15 on the three biggest (22 and 23 Nov, 3 Dec); 4 to 8 on busy days without one |
  | Devices that can get an alert | 0 |
  | Exam date set | 5 learners, 4 of them on a day that isn't a board day |
  | Answers by subject, 14 days | Math 91%, EE 6%, ESAS 3%. The board weighs EE 45%, ESAS 30%, Math 25% |
  | Content | 38,610 questions, 237 assigned sets, 50 lessons; 1 assigned set taken in 14 days |

  The content is well ahead of the use. What brings learners back is worth more now than more content or tools.

## What to do next, in order

Ranked by what the figures above say. Size: S is under a day, M is one pull request, L is several.

| # | Improvement | Why | Size |
|---|---|---|---|
| 1 | **Battle nights and Today's five, over January.** The first night (27 Dec, Mathematics, 20 questions): 2 signed up and 3 played. No one was there at 9:00; the first came at 9:04 and it began at 9:05. All three finished and had their results together. Compare the next three, and how many finish [Today's five](../FEATURES.md) each day (first answers that day to the ids in `DailySet`). A **Mixed set** would bring EE and ESAS into the nights too | A set to share reached 12 to 15 learners in November; one fixed hour now reaches 3 | S |
| 2 | **Measure the way back in and the subject balance** (#463, #496), about 2027-01-06: how many who open the app answer something (5 of 13, then 6 of 17), whether new accounts answer a first question (0 of 3), EE's share (6%), and how many hold a badge (2 of 34) or wear anything (0). On 2026-12-26 it was 5 of 15 who opened in 14 days | Says whether to go further or try something else | S |
| 3 | **See whether anyone can be reached:** Admin › Learners shows who has alerts on. The install card (after a finished session) and **Remind me** (battle nights) are both in; check with the next measurement | No device had alerts on 2026-12-23 | S |
| 6 | **A push when a scheduled set opens** | Sets already take opening dates. Worth it once item 3 finds someone to reach | S |
| 7 | **Moving drawings, the next batch:** Electric Circuits 2, Electrical Machinery 1, Power System Analysis. Each topic is a file in `features/lessons/moves/` | The pilot (Algebra, Electric Circuits 1) is built. By board weight, once learners have had it for a while | L |
| 8 | **Add the 2028 board dates** to `features/account/boardDates.js` once PRC publishes them, about October 2027. The 2027 dates are in: learners pick one, and Today offers to correct a date that isn't a board day | Without them the buttons disappear after September 3, 2027 | S |
| 9 | **Classes** | Needed once a second review group joins. Changes the database | L |

**The list being built:** [speed, Library, Admin, Settings and structure](superpowers/specs/2026-12-23-library-admin-settings-and-speed.md),
measured on every screen. Speed: Today opens at once (#483); the mock board and the first download are lighter (#484). The two largest files are split. The list is complete; the moving drawings have their pilot (item 7).
 Phase 1, [Settings in short pages](superpowers/specs/2026-12-23-settings-pages-design.md), is live (#469). Phase 2, Admin, is
built: [its front page](superpowers/specs/2026-12-24-admin-front-page-design.md) (#471), then the learners' table and System at a
glance. The owner wants the Question bank overview on top, before the search. Phase 3,
[Library's front page](superpowers/specs/2026-12-24-library-front-page-design.md), is live (#474); the same top and smaller empty screens (B3, B5)
are phase 5 below.

**Live 2026-12-26:** [five improvements from an audit](superpowers/specs/2026-12-25-five-improvements-design.md) (#490 to #494). After them,
**from opening to answering** (#496 to #498): one first step for a new account, Getting started gone after 30 answers, the exam date in
one tap, a shared link that says what it opens, and AI failures that name their feature. Read just before them, to compare with later
(totals only): 17 of 36 opened the app in 14 days and 6 answered; the 3 accounts made in 30 days never answered (13 of 36 never have);
17 of the 20 learners last here still had Getting started; 0 devices with alerts; no battle night set.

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
- [ ] **Yes or no:** run `history:archive`. Edit history is 111 MB of the 237 MB database (the limit is 500 MB).
- [ ] **Android push,** if the phone app is still wanted: [`mobile/capacitor-android.md`](mobile/capacitor-android.md).

## Still to check

- **Repeated questions:** the first check (2026-12-26) found 1,825 and none is merged yet. Press **Check the bank** (Admin › Question bank ›
  Fix) again, then **Merge the exact ones**: about 980 by a copy of the bank from 2026-12-27, up from about 500 once the same words count
  as exact. About 960 reworded ones are left, 50 to a page, each naming the words that differ. The import now refuses reworded repeats.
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
- **After the clock runs out, results wait for every sitting to be recorded:** about 50 s for 36 people who all finish in the last seconds, a few seconds when they finish apart. Recording one takes about 5 s, most of it one query after another per topic (`services/telemetryService.js`): the next thing to speed up if big battles become usual.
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
