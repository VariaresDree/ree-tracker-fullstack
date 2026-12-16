# PR 3: Rankings page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rankings gets its own page (`/rankings`) with three tabs (Exams, Overall, This week), a "Your standing"
card, online dots with an opt-out, and a fairer Overall score (first tries only, board-weighted, cautious).

**Architecture:**
- **Backend:**
  - a pure estimator (`engine/rankScore.js`);
  - a per-learner score cache table refreshed incrementally inside the existing leaderboard rebuild;
  - a weekly rank snapshot;
  - presence stamped by the auth middleware;
  - one new route file (`routes/rankingsRoutes.js`) for the three lists.
- **Frontend:** a lazy `features/rankings/` page reached from the sidebar, the phone header and the old Exams tab.

**Tech Stack:** Express + Prisma (Postgres), Vitest; React 18 + Vite PWA, Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md`, Part C (and Approaches 1–3).

## Global Constraints

- **Branch:** commit only on `claude/admiring-ride-u25u72`.
- **Commit trailer**, on every commit: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01L1Yfnp15nvmWbEeYgRdBVR`.
- **No model identifiers** in code, comments, commits or the PR.
- **Free tiers only.**
  - No new always-on process.
  - No new cron: the daily recompute rides the existing demand-gated rebuild (see Task 3).
- **One migration** (`20270117000000_rankings_page`).
  - It must pass `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
    against a scratch Postgres.
  - Additive only: new nullable or defaulted columns, new tables. Nothing dropped.
- **Practice is untouched.** `User.thetaRating` and its writers stay as they are.
- **No user-facing feature is removed.**
  - The Exams › Rankings tab becomes a link card to `/rankings`.
  - `/exams?tab=rankings` redirects there.
- **Boot bundle stays under 700 kB** (`npm run check:bundle`; 682,945 B now). The page and its parts load lazily.
- **Privacy:**
  - no "last seen at" times anywhere;
  - presence shows only "online now" (seen within 2 min) or "active today", and only for users with
    `showPresence = true`;
  - the header counts include only those users.
- **Copy:** plain words, sentence case, no exclamation marks.
- **Accessibility:**
  - every control is at least 44 px on touch;
  - medal and dot colours pass WCAG AA against both themes' card backgrounds;
  - the online dot is never the only signal: it has text for screen readers ("online").
- **`FEATURES.md`** changes in the same commit as the behaviour it describes, with no contradicting sentence.
- **Tests:**
  - backend `cd ree-tracker-backend && DATABASE_URL=postgres://x@localhost/x npx vitest run`;
  - frontend `cd ree-tracker && npx vitest run`;
  - lint `npm run lint:ratchet --workspace=ree-tracker` (0 errors).
- **Never touch the production database.** Tests mock Prisma as the existing tests do.

## Review Focus

- **A learner with answers in one subject only** must not top Overall. Pinned in Task 2 (`one-subject learner ranks
  below a balanced one`).
- **Repeating questions** must not raise the score. Only the first graded answer to each question counts. Pinned in
  Task 2 (`repeats are ignored`) and Task 3 (the SQL picks the first try).
- **Exams list visibility:**
  - a learner who hasn't finished a first try sees "Sit it to see the ranking", never names or scores;
  - the server must refuse the rows, not just hide them.
  - Pinned in Task 4 (`hidden until you sit it`).
- **A hidden-presence user** never shows a dot, "active today", or a count. Pinned in Task 4 (`showPresence false
  hides the dot and the count`).
- **A deleted try** (hidden from history) is gone from the Exams list, and the next try becomes the first. Pinned in
  Task 4 (reuses `sittingsFor`, test `a deleted first try lets the next one count`).

---

## File map

| File | Change | Task |
|---|---|---|
| `ree-tracker-backend/prisma/schema.prisma`, `prisma/migrations/20270117000000_rankings_page/migration.sql` | new columns and tables | 1 |
| `src/services/telemetryService.js` (+ test) | writes `serverGraded` | 1 |
| `src/engine/rankScore.js` (+ `tests/rankScore.test.js`) | new pure estimator | 2 |
| `src/services/rankScores.js` (+ test), `src/services/leaderboardService.js` (+ test) | cache, ordering, snapshot | 3 |
| `src/middlewares/authMiddleware.js`, `src/services/presence.js` (+ tests), `src/routes/userRoutes.js`, `src/schemas/userSchemas.js` | presence | 4 |
| `src/routes/rankingsRoutes.js` (+ `tests/rankingsRoutes.test.js`), `server.js`, `src/services/assignedExams.js` | lists | 4 |
| `ree-tracker/src/features/rankings/*`, `App.jsx`, `layouts/{navModel.js,BottomBar.jsx,Sidebar.jsx,PhoneHeader.jsx,MainLayout.jsx}`, `pages/Exams.jsx` | page, nav, heartbeat | 5 |
| `features/rankings/*` | tabs, standing, rows | 6 |
| `pages/Account.jsx` (+ a `PrivacySettings` component), `features/assigned-exams/AssignedExamsTab.jsx`, `FEATURES.md`, `docs/NEXT_STEPS.md` | privacy switch, copy, docs | 7 |

---

### Task 1: Schema, migration, and `serverGraded` on new attempts

**Files:**
- Modify: `ree-tracker-backend/prisma/schema.prisma`, `src/services/telemetryService.js`
- Create: `prisma/migrations/20270117000000_rankings_page/migration.sql`
- Test: the existing telemetry test file covering `recordAttempts` (find it with grep `recordAttempts` in `tests/`)

**Interfaces (produces):**
- `User`:
  - `lastSeenAt DateTime?`;
  - `showPresence Boolean @default(true)`.
- `QuestionAttempt.serverGraded Boolean @default(false)`, plus the new index
  `@@index([userId, questionId, createdAt])` for the first-try query.
- New `RankScore`, the per-learner cache (one row per user, `onDelete: Cascade` from User):
  - `userId String @id`;
  - `score Float`: the combined cautious θ;
  - `se Float`;
  - `subjects Json`: `{ Mathematics: {theta, se, n}, ESAS: {…}, EE: {…} }`;
  - `items Int`: counted first tries;
  - `computedAt DateTime`.
- New `RankSnapshot`:
  - `userId String`, `weekStart String` (Manila `YYYY-MM-DD` Monday), `rank Int`, `score Float`, `createdAt`;
  - `@@id([userId, weekStart])` and `@@index([weekStart])`;
  - `onDelete: Cascade`.
- `LeaderboardEntry` adds:
  - `rankScore Float @default(0)`;
  - `rankSe Float @default(1)`;
  - `subjectScores Json?`;
  - `rankItems Int @default(0)`;
  - `prevRank Int?`.
- Telemetry keeps `_serverGraded` and writes it as `serverGraded` (the column) instead of stripping it.

- [ ] **Step 1: Write the failing test.** `recordAttempts writes serverGraded`:
  - an attempt with `userAnswer` is written with `serverGraded: true`;
  - a self-graded one (no `userAnswer`) with `serverGraded: false`.
- [ ] **Step 2: Run, see it fail.**
- [ ] **Step 3: Implement.**
  - Update the schema, then write `migration.sql` by hand to match: `ALTER TABLE … ADD COLUMN`, `CREATE TABLE`,
    `CREATE INDEX`, FKs with `ON DELETE CASCADE`. Follow the naming in the latest existing migration folder.
  - **Check parity:** start a scratch PG16 cluster (`initdb` / `pg_ctl` on port 5499, socket `/tmp/pgsock5499`) and
    apply all migrations. Then run `DATABASE_URL=postgresql://postgres@localhost:5499/scratch npx prisma migrate diff
    --from-config-datasource --to-schema prisma/schema.prisma --exit-code`. Expected: exit code 0.
  - In `telemetryService.js` (line ~262), stop stripping `_serverGraded`, and map it to `serverGraded`.
  - Run `npx prisma generate`.
  - Account deletion (`userRoutes.js:96`) also deletes `RankScore` and `RankSnapshot` rows if no cascade covers
    them. Cascade covers them via the User FK, so verify and say so.
- [ ] **Step 4: Run** the backend suite: PASS.
- [ ] **Step 5: Commit** "Rankings: schema for presence, ranking scores and weekly snapshots".

---

### Task 2: The ranking score (pure)

**Files:**
- Create: `ree-tracker-backend/src/engine/rankScore.js`, `tests/rankScore.test.js`

**Interfaces (produces):**
- Constants:
  - `HALF_LIFE_DAYS = 60`;
  - `WINDOW_DAYS = 180`;
  - `RANKED_MIN_ITEMS = 100`;
  - `GRID_STEP = 0.05` over θ ∈ [−4, 4];
  - `DEFAULT_WEIGHTS = { Mathematics: 0.25, ESAS: 0.30, EE: 0.45 }`.
- `answerWeight(ageDays) → number`: `0.5 ** (ageDays / 60)`, never negative age (clamp at 0).
- `eapEstimate(responses) → { theta, se, n }`.
  - `responses` is `[{ correct: boolean, a, b, c, weight }]`.
  - Use the N(0,1) prior and the weighted 3PL likelihood (`p3pl` from `engine/irt.js`) on the grid.
  - `theta` is the posterior mean and `se` the posterior SD (no floor). `n` is the response count.
  - Empty input gives `{ theta: 0, se: 1, n: 0 }` (the prior).
- `rankScoreFor(rowsBySubject, weights = DEFAULT_WEIGHTS) → { score, se, subjects, items }`.
  - `rowsBySubject`: `{ [subject]: responses[] }`.
  - Each subject's cautious value is `theta − se`.
  - `score = Σ weight_s · cautious_s` over the three subjects, with a missing subject at the prior (cautious −1).
  - `se = sqrt(Σ w² se²)`.
  - `subjects`: `{ [s]: { theta, se, n } }` for the three subjects.
  - `items`: total `n`.
- `toPercent(theta) → integer 0–100`: `Math.round(clamp((theta + 4) / 8, 0, 1) * 100)`, the existing ability scale.

- [ ] **Step 1: Write the failing tests:**
  - `answerWeight` gives 1 at 0 days, 0.5 at 60 days, 0.25 at 120 days;
  - `eapEstimate([])` is the prior;
  - more correct answers raise θ;
  - SE shrinks as n grows (n = 10 vs n = 200 at the same accuracy);
  - `one-subject learner ranks below a balanced one`: 300 Math answers at 90% vs 100 answers in each subject at
    70%. The balanced learner's `score` is higher;
  - `repeats are ignored` belongs to Task 3 (the selection), so assert here only that the score of identical
    inputs is deterministic;
  - `toPercent(-4) = 0`, `toPercent(0) = 50`, `toPercent(4) = 100`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.** Precompute the grid and the prior once at module load.
- [ ] **Step 4: Run** `npx vitest run tests/rankScore.test.js`: PASS.
- [ ] **Step 5: Commit** "Rankings: a cautious, board-weighted ranking score".

---

### Task 3: Score cache, Overall order and weekly snapshot in the leaderboard rebuild

**Files:**
- Create: `ree-tracker-backend/src/services/rankScores.js`, `tests/rankScores.test.js`
- Modify: `src/services/leaderboardService.js` (+ its test), `src/services/assignedExams.js` (export only, see Task 4)

**Interfaces:**
- Consumes: Task 2's `rankScoreFor`, `answerWeight`, `WINDOW_DAYS`, `RANKED_MIN_ITEMS`; `itemParams` from
  `engine/irt.js`; `getSyllabusWeights` from `services/questionPool.js`.
- Produces:
  - `firstTries(userId, now) → rows`. A `$queryRaw` returns each graded first try within the window:
    - for each `(questionId)`, the user's earliest attempt (by `COALESCE("answeredAt","createdAt")`) among graded
      attempts;
    - kept only if that earliest one is within `WINDOW_DAYS`;
    - graded means `"serverGraded" = true OR ("selectedAnswer" IS NOT NULL AND "selectedAnswer" <> '')`;
    - joined to `Question` for `irtA`, `irtB`, `irtC`, `calibrationN`, `difficulty`;
    - columns: `subject` (the attempt's), `isCorrect`, `at`, and the item params.
    - Use an item's stored params only when `calibrationN >= 30`; otherwise `itemParams({ difficulty })`.
  - `refreshRankScores(now) → number` (users recomputed). It recomputes users who:
    - have no `RankScore` row and at least one attempt; or
    - have an attempt with `createdAt > RankScore.computedAt`; or
    - have `computedAt` older than 24 h, so decay is applied daily without a cron.
    - It upserts `RankScore` for each.
    - At most 25 users per call, oldest first, so one rebuild stays short. The rest catch up on later rebuilds.
  - `buildEntries` (leaderboardService):
    - ranks users who are active in the last 30 days and have `RankScore.items >= RANKED_MIN_ITEMS`;
    - orders by `RankScore.score` desc, then `lastActive` desc, then id;
    - copies `rankScore`, `rankSe`, `subjectScores`, `rankItems` into each entry;
    - keeps `thetaRating` and the existing stats columns;
    - `RANK_MIN_ANSWERS` is replaced by `RANKED_MIN_ITEMS` everywhere it gates ranking; `neededFor` in
      leaderboardRoutes uses it too.
  - Weekly snapshot:
    - `manilaWeekStart(date) → 'YYYY-MM-DD'` (the Monday, Manila time) in `rankScores.js`;
    - when no `RankSnapshot` rows exist for the current week start, the rebuild inserts one per new entry
      (`createMany`, `skipDuplicates`);
    - `prevRank` on each entry is that user's snapshot rank for the current week start (the rank at the week's
      first rebuild), or null.
  - Order inside `doRefresh`:
    1. `refreshRankScores` (its errors are logged and swallowed, so the old scores stay);
    2. read all `RankScore` rows;
    3. build;
    4. write the entries;
    5. write the snapshot if missing.

- [ ] **Step 1: Write the failing tests** (Prisma mocked as in the existing `leaderboardService` tests):
  - `buildEntries orders by rankScore, not thetaRating`;
  - `a learner under 100 items is not ranked`;
  - `prevRank comes from this week's snapshot`;
  - `the first rebuild of a week writes a snapshot, later ones don't`;
  - `refreshRankScores recomputes only users with new attempts or a day-old score`;
  - `repeats are ignored`: unit-test the row-to-responses step (a `toResponses(rows, now)` helper exported from
    `rankScores.js`) with two rows for one question; only the first counts. The SQL picks the first try; the helper
    must also de-duplicate by `questionId` as a guard;
  - `manilaWeekStart`: Sunday 23:30 Manila is still that week; Monday 00:10 Manila starts a new one.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.** Run the SQL once with `EXPLAIN` against the scratch DB from Task 1 to confirm it uses
  `QuestionAttempt_userId_questionId_createdAt_idx`, and paste the plan into the report.
- [ ] **Step 4: Run** the backend suite: PASS. Existing leaderboard route tests that assumed the 20-answer bar or
  θ order are updated; list them in the report.
- [ ] **Step 5: Commit** "Rankings: Overall order by the ranking score, with a weekly snapshot".

---

### Task 4: Presence, and the three ranking lists

**Files:**
- Create:
  - `ree-tracker-backend/src/services/presence.js`, `tests/presence.test.js`;
  - `src/routes/rankingsRoutes.js`, `tests/rankingsRoutes.test.js`.
- Modify:
  - `src/middlewares/authMiddleware.js`;
  - `server.js` (mount `/api/rankings` and `POST /api/presence`);
  - `src/routes/userRoutes.js` and `src/schemas/userSchemas.js` (`showPresence` in `PUT /settings`, and in the
    profile GET);
  - `src/services/assignedExams.js` (`sittingsFor` also selects `"timeTakenSecs"`).

**Interfaces:**
- **`presence.js`:**
  - `noteSeen(userId, now)`. Writes `User.lastSeenAt` at most once per 60 s per user (an in-memory
    `Map<userId, ms>`, capped at 5,000 entries, oldest evicted). Fire-and-forget; errors are logged at warn.
  - `presenceFor(userIds, now) → Map<userId, 'online' | 'today' | null>`:
    - only for users with `showPresence`;
    - `'online'` means `lastSeenAt` within 2 min;
    - `'today'` means an `ActivityLog` row for today's Manila date;
    - one query each.
  - `presenceCounts(now) → { online, today }` counts showPresence users only.
- **Auth middleware:** calls `noteSeen(decoded.uid)` after `ensureUserExists`, without awaiting.
- **`POST /api/presence`** (auth) returns `204`. The middleware already stamped it.
- **`GET /api/rankings/overall?cursor=&limit=50`:**
  - Returns `{ items, nextCursor, me, provisional, presence: {online, today}, stale }`.
  - Items come from `LeaderboardEntry` in rank order. Each item:
    - `{ rank, uid, displayName, score: toPercent(rankScore), subjects: { Mathematics, ESAS, EE } }`, each subject
      either `toPercent` or `'few'` when its `n < 10`;
    - `change: prevRank == null ? null : prevRank − rank`;
    - `presence`.
  - Paging uses the same `snap:` / `live:` cursor scheme as `/api/leaderboard/paginated`. Read
    `parseCursor`/`respondStale` there and reuse them by moving them to a small shared module, not copying them.
  - `me`, the standing:
    - `{ rank, of, topPercent, gapToNext, change, score, provisional, needed }`;
    - `gapToNext` is the score points behind the rank above, or null at #1;
    - `topPercent = ceil(rank / of × 100)`;
    - when provisional, `needed = RANKED_MIN_ITEMS − items`.
  - `provisional`, on the first page only: active learners in 30 days with `0 < items < RANKED_MIN_ITEMS`. Each is
    `{ uid, displayName, items, needed, presence }`, at most 50.
- **`GET /api/rankings/week`:**
  - Covers graded answers (the Task 3 definition) since this Manila week's Monday, grouped by user: answers, correct,
    distinct Manila days.
  - Ordered by answers desc, then accuracy desc, then id.
  - Items are `{ rank, uid, displayName, answers, accuracy (0–100), days, presence }` for everyone with ≥1 answer.
  - `me` is `{ rank, of, answers, gapToNext }`; `presence` as above.
  - Cached in memory for 45 s (one shared copy; `me` computed per request from it).
- **`GET /api/rankings/exams`:**
  - Returns the picker: published assigned sets whose section mode is timed, with ≥3 takers (`CLASS_MIN`).
  - Each is `{ id, title, sectionName, takers, visible, closed }`.
  - `visible` is true when the requester has a first sitting of it (in `summarize`), or the set is closed
    (`availabilityOf === 'closed'`).
  - Ordered: Preboard and Weekly Exam sections first, then newest `publishedAt`.
- **`GET /api/rankings/exams/:id`:**
  - Returns `403 { error: 'Sit it to see the ranking.' }` unless visible, and `404` for an unknown or unpublished
    set.
  - Otherwise `{ exam: {id, title}, stats: {takers, average, median, top}, items, me }`:
    - `items` is each learner's first sitting: `{ rank, uid, displayName, score (pct), timeSecs, finishedAt,
      presence }`;
    - ordered by score desc, then `timeSecs` asc, then `finishedAt` asc;
    - built from `sittingsFor` + `summarize` (with `timeTakenSecs` threaded into the first-sitting record) so it
      always agrees with the reviewer's Results.

- [ ] **Step 1: Write the failing tests:**
  - presence:
    - `noteSeen writes at most once a minute`;
    - `showPresence false hides the dot and the count`;
    - `online within 2 minutes, today from ActivityLog`;
  - routes:
    - `overall returns rank, score percent, subject percents and change`;
    - `a provisional learner gets needed`;
    - `week orders by answers then accuracy`;
    - `exams picker marks visibility`;
    - `hidden until you sit it`: 403 on the rows for a non-taker of an open set;
    - `a closed set is visible to everyone`;
    - `exam rows order by score, then time`;
    - `a deleted first try lets the next one count`, using `sittingsFor`'s existing hidden filter: the mocked
      sittings exclude the hidden row;
    - `PUT /settings saves showPresence`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the backend suite: PASS.
- [ ] **Step 5: Commit** "Rankings: presence and the Exams, Overall and This week lists".

---

### Task 5: The page, its place in the navigation, and the heartbeat

**Files:**
- Create:
  - `ree-tracker/src/features/rankings/RankingsPage.jsx`;
  - `features/rankings/rankingsApi.js`;
  - `features/rankings/usePresenceHeartbeat.js`;
  - tests next to them.
- Modify: `App.jsx`, `layouts/navModel.js`, `layouts/BottomBar.jsx`, `layouts/Sidebar.jsx`,
  `layouts/PhoneHeader.jsx`, `layouts/MainLayout.jsx` (or wherever the authed shell mounts once per session),
  `pages/Exams.jsx`, `services/apiCache.js` if it lists per-user URLs.

**Interfaces:**
- **`rankingsApi.js`:**
  - `fetchOverall(cursor)`, `fetchWeek()`, `fetchExamPicker()`, `fetchExamRanking(id)`, `sendHeartbeat()`.
  - Each uses `safeApiRequest`/`apiRequest` like `dbQueries.js`, and adds `day=<todayManila()>` to GET URLs (see the
    comment above `fetchPaginatedLeaderboard`).
  - `fetchExamRanking` returns `{ hidden: true }` on 403.
- **`usePresenceHeartbeat()`:**
  - Runs while signed in, `document.visibilityState === 'visible'` and `navigator.onLine`.
  - `sendHeartbeat()` now, then every 60 s.
  - Stops on hide or offline, and restarts on show.
  - Mounted once in the authed shell.
- **Nav:**
  - `PRIMARY_NAV` gains `{ id: 'rankings', to: '/rankings', label: 'Rankings', icon: Trophy, desc: 'Exams, overall
    and this week', segments: ['rankings'], bar: false }` after Progress.
  - `BottomBar` skips items with `bar === false`, so it keeps five.
  - `Sidebar` shows it.
  - `PhoneHeader` gets a trophy `Link` to `/rankings` (`aria-label="Rankings"`, `touch-target`) before the focus
    launcher.
- **Route:** `rankings` under `AppShell`, lazy (`page('Rankings', <RankingsPage />)`).
- **Exams:**
  - `?tab=rankings` redirects to `/rankings` (`<Navigate replace>`).
  - The Rankings tab entry stays in the tab list, but selecting it navigates to `/rankings`.
  - Its old content is removed: `RankingsTab.jsx`, `YourRankCard.jsx`, `rankingsPaging.js` and their tests are
    deleted if nothing else imports them (grep first).
- **`RankingsPage` shell:**
  - `PageHeader` titled "Rankings", with the presence line "● 5 online · 12 today" as its `meta`.
  - Tabs Exams | Overall | This week, kept in `?tab=` and defaulting to `overall`.
  - Each tab body is a lazy component from Task 6. Task 5 renders a placeholder `EmptyState` per tab, which Task 6
    replaces.

- [ ] **Step 1: Write the failing tests:**
  - `navModel` has rankings with `bar: false`; `activeNavId('/rankings') === 'rankings'`;
  - the bottom bar renders five items;
  - the phone header has a Rankings link;
  - `/exams?tab=rankings` lands on `/rankings`;
  - the heartbeat:
    - sends on mount;
    - sends again after 60 s;
    - sends nothing while hidden (fake timers, stubbed `document.visibilityState`).
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the frontend suite, lint, then `VITE_BACKEND_URL=http://localhost:5000 npm run build
  --workspace=ree-tracker` and `npm run check:bundle --workspace=ree-tracker`: PASS and under budget.
- [ ] **Step 5: Commit** "Rankings: its own page, in the sidebar and the phone header". `FEATURES.md` gets the new
  page's entry and the Exams tab change.

---

### Task 6: The three tabs, your standing, and the rows

**Files:**
- Create in `ree-tracker/src/features/rankings/`:
  - `StandingCard.jsx`, `RankRow.jsx`, `OverallTab.jsx`, `WeekTab.jsx`, `ExamsTab.jsx`, `HowRankingsWork.jsx`;
  - tests.
- Modify: `RankingsPage.jsx`.

**Interfaces:**
- Consumes: Task 5's `rankingsApi.js`; Task 4's response shapes.
- **`RankRow({ rank, name, main, detail, change, presence, me })`:**
  - The rank number is medal-coloured for 1–3 (the existing `--rank-gold|silver|bronze` tokens, mixed toward the
    text colour as `RankingsTab` did).
  - The online dot is a `span` with an `sr-only` "online" or "active today".
  - `change`: ▲n (success tone) or ▼n (danger tone), or nothing. Its label is "up n since last week" / "down n since
    last week".
  - It is a list item (`li`), not a button.
- **`StandingCard({ standing, tab })`:**
  - Overall: "#7 of 23 · Top 30%", "▲2 since last week" and "Score 58 · 3 behind #6".
  - Provisional: "Not ranked yet · 64 of 100 questions" and "Answer 36 more to get a rank".
  - This week: "#3 of 15 this week · 120 answers".
  - Exams: "#4 of 12 · 78%".
  - Null standing renders nothing.
- **`OverallTab`:**
  - The list in pages of 50 with a "Show more" button. The cursor is echoed back; a stale reply shows "Rankings
    updated" with a Refresh button that restarts from page 1.
  - Detail line: "EE 61 · ESAS 66 · Math 70", a thin subject as "EE: few answers".
  - Then a "Provisional (not ranked yet)" list, each "64 of 100 questions".
  - When your row is in the list but scrolled out of view, a copy of it is pinned at the bottom of the viewport,
    above the bottom bar (IntersectionObserver; `position: sticky` inside the list container).
- **`WeekTab`:** detail "82% right · 4 days". It has no change arrows.
- **`ExamsTab`:**
  - A `Select` picker of the sets.
  - A hidden one reads "<label> · Sit it to see the ranking"; the default is the newest visible set.
  - The header line reads "12 took it · average 64% · median 66% · top 92%".
  - Rows read "78% · 1 h 12 min".
  - A hidden set shows an `EmptyState`: "Sit it to see the ranking. Your first timed try counts."
  - Labels use `labelText(setLabel(title))` from `features/assigned-exams/setLabel.js`.
- **`HowRankingsWork`:** a `Modal` opened from a small "How rankings work" link under the tabs. Copy, plain words:
  - **Overall:** "Your first answer to each question in the last 6 months, newer answers counting more, scored per
    subject and combined with the board's weights (EE 45%, ESAS 30%, Math 25%). Repeats don't count. To be fair to
    small samples we rank by a careful estimate, so a few lucky answers can't put you on top. You get a rank after
    100 questions."
  - **This week:** "Answers since Monday, then accuracy."
  - **Exams:** "Each person's first timed try of a set: score, then time. You see a set's ranking once you've sat it,
    or once it closes."
  - **Online:** "A green dot means online now; 'active today' means they studied today. Turn yours off in Account ›
    Privacy."

- [ ] **Step 1: Write the failing tests** (fetch mocked):
  - `Overall shows rank, name, score and subject line`;
  - `top three get medal colours`;
  - `change arrows read up/down since last week`;
  - `a thin subject reads few answers`;
  - `Show more loads the next page with the cursor`;
  - `a stale page offers Refresh`;
  - `provisional learners are listed with what they need`;
  - `your own row is highlighted`;
  - `This week shows answers, accuracy and days`;
  - `Exams picker defaults to the newest visible set`;
  - `a hidden set says Sit it to see the ranking and shows no names`;
  - `exam rows show score and time`;
  - `the standing card follows the tab`;
  - `the online dot has screen-reader text`;
  - `How rankings work opens and closes`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the frontend suite and lint: PASS.
- [ ] **Step 5: Commit** "Rankings: Overall, This week and Exams tabs with your standing". `FEATURES.md` describes the
  three tabs, the standing card and the provisional list.

---

### Task 7: The privacy switch, the start sheet line, and docs

**Files:**
- Create: `ree-tracker/src/features/account/PrivacySettings.jsx` (+ test), or follow the folder the other Account
  sections use.
- Modify: `pages/Account.jsx`, `features/assigned-exams/AssignedExamsTab.jsx` (StartSheet copy), `FEATURES.md`,
  `docs/NEXT_STEPS.md`.

**Interfaces:**
- **`PrivacySettings`:**
  - Reads `showPresence` from the profile GET and saves with `PUT /api/user/settings { showPresence }`.
  - A switch labelled "Show when I'm online", with the hint "Others see a green dot when you're online, and 'Active
    today' after you study. When it's off, you still appear in rankings."
  - On failure, it reverts and shows an error toast.
- **Account:** a new `Section id="privacy" title="Privacy"` placed after Notifications, plus its jump link.
- **StartSheet, Timed mode:**
  - "Your reviewer sees your first timed attempt, so take it when you're ready." becomes "Your first timed try
    counts for your reviewer and in this set's ranking, so take it when you're ready."
  - The retake variant becomes "Your first timed try is the one your reviewer and this set's ranking count; this one
    counts toward your best."
- **Docs:**
  - `FEATURES.md`: the Privacy section, and the start sheet line.
  - `docs/NEXT_STEPS.md`: one line for PR 3.

- [ ] **Step 1: Write the failing tests:**
  - `the privacy switch saves showPresence`;
  - `a failed save reverts the switch`;
  - `Account lists a Privacy section`;
  - `the start sheet says the first timed try counts in the ranking`.
- [ ] **Step 2: Run, see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the frontend suite and lint: PASS.
- [ ] **Step 5: Commit** "Rankings: a privacy switch for online status, and the start sheet says what counts".

---

### Task 8: Verify, look, open the PR

- [ ] **Step 1:** Run every check:
  - the backend and frontend suites;
  - lint;
  - the build with `VITE_BACKEND_URL`;
  - `check:bundle` and `check:sw`;
  - migration parity.
- [ ] **Step 2: Look check.** Playwright at 375 px and 1280 px against a git-excluded proof page with stubbed
  replies: each tab, the standing card, the pinned own row, provisional, a hidden exam, the How sheet, and Account ›
  Privacy. Check for no horizontal overflow, and that the medal and dot contrast passes AA in light and dark (compute
  it from the computed colours).
- [ ] **Step 3:** Final review, one fix wave, a scoped re-review. Then push and open the PR (What / Why / How /
  Checks / After deploy, footer lines), send the screenshots, and ask whether to watch it.
- [ ] **After deploy (owner):**
  - the migration applies on Render;
  - the first rebuilds fill `RankScore` 25 users at a time, so it takes about a minute with the page open;
  - open Rankings on a phone.
