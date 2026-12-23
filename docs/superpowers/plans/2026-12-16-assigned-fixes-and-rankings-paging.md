# PR 1: Rankings paging, the NEW badge and set names — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the three bugs the owner reported (rankings repeating, "131 new" never clearing, set names that lose
their topic) and ship the app review doc, as one pull request.

**Architecture:**
- **Rankings paging:** the server owns paging. A cursor tied to one leaderboard snapshot, a `rank` on every row, and
  the learner's own row returned beside the page as `me`. The client only follows `nextCursor` and merges by `uid`.
- **NEW badge:** one stored "seen" time per learner (`User.assignedSeenAt`) and one shared client rule
  (`isNewFor` in `examMath.js`).
- **Set names:** a pure `setLabel(title)` helper replaces `shortTitle` on every screen that names an assigned set.

**Tech Stack:** React 18 + Vite PWA, Vitest + Testing Library (frontend); Express + Prisma + Postgres, Vitest +
supertest (backend).

**Spec:** `docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md`, Part A, plus Part E's doc and invisible
cleanup. Parts B (layout) and C (Rankings page) get their own plans once this PR is merged.

## Global Constraints

- **Branch:** commit only on `claude/admiring-ride-u25u72`; one PR into `main`, using `.github/pull_request_template.md`.
- **Commit trailer**, on every commit:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01L1Yfnp15nvmWbEeYgRdBVR`.
- **No model identifiers** in code, comments, commits or the PR.
- **`FEATURES.md`** changes in the same commit as the behaviour it describes (CLAUDE.md rule).
- **Free tiers only.** No new service, no new always-on process.
- **Boot bundle stays under 700 kB** (`npm run check:bundle`; it is at about 675 kB). New code joins existing lazy
  chunks; nothing new is imported by the boot path.
- **No user-facing feature is removed.** Only invisible dead code may go (Task 8).
- **Copy:** plain words, sentence case, no exclamation marks. "Rankings updated" and "Refresh" are the stale-list copy.
- **Repo is public:** no pack or handout text is committed. Set titles are names, not handout content, and may go in
  the test fixture.
- **Production database:** read-only from this session (the fixture query in Task 5). The migration runs on Render's
  deploy, not from here.

## Review Focus

- **A ranking rebuild between two page requests** (every 45 s): the second request must return `stale: true`, never a
  page from the new snapshot glued to the old one. Pinned in Task 1 (`a cursor from an older snapshot returns stale`).
- **Ties in the live fallback** (two learners with the same θ): `orderBy thetaRating desc` alone lets Postgres return
  ties in any order, so offset paging could repeat or skip one. The fallback orders by `thetaRating desc, id asc`.
  Pinned in Task 1 (`fallback orders ties by id`).
- **A newcomer whose `assignedSeenAt` is empty:** NEW counts only sets that became available after they joined, not
  all 132. Pinned in Task 3 (`GET sends createdAt when the learner has never opened Assigned`) and Task 4.
- **A set published early that opens later** (a weekly exam published Monday, opening Saturday): it turns NEW when it
  opens, even if the learner visited Assigned in between. Pinned in Task 4 (`isNewFor uses the later of publishedAt and
  opensAt`).
- **Titles that fit no pattern** (`D2026F Quiz No.1`, a title with " - " inside a topic name, an empty title): shown as
  written, never blank. Pinned in Task 5 (fixture test over every live title, plus the edge rows).

---

## File map

| File | Change | Task |
|---|---|---|
| `ree-tracker-backend/src/routes/leaderboardRoutes.js` | snapshot cursor, `rank` on rows, `me`, fallback paging | 1 |
| `ree-tracker-backend/tests/leaderboardPaginated.test.js` | new | 1 |
| `ree-tracker-backend/tests/leaderboardStreak.test.js` | self row read from `me` | 1 |
| `ree-tracker/src/services/dbQueries.js` | `fetchPaginatedLeaderboard` shape, `normalizeAgent` keeps `rank` | 2 |
| `ree-tracker/src/features/exams/rankingsPaging.js` | new: `mergeByUid` | 2 |
| `ree-tracker/src/features/exams/RankingsTab.jsx` | follow the cursor, server ranks, stale prompt | 2 |
| `ree-tracker-backend/prisma/schema.prisma` + migration `20270116000000_user_assigned_seen_at` | `User.assignedSeenAt` | 3 |
| `ree-tracker-backend/src/services/assignedExams.js`, `src/routes/assignedExamRoutes.js` | `seenAtFor`, `markSeen`, `POST /seen` | 3 |
| `ree-tracker/src/features/assigned-exams/examMath.js` | `availableAt`, `isNewFor`, `newExams(items, seenAt)`; later drop `shortTitle` | 4, 6 |
| `ree-tracker/src/features/assigned-exams/assignedExamsApi.js` | `seenAt` on the board, `markAssignedSeen` | 4 |
| `ree-tracker/src/pages/Exams.jsx`, `features/assigned-exams/NewExamLink.jsx`, `SetRow.jsx`, `AssignedExamsTab.jsx` | NEW rule | 4 |
| `ree-tracker/src/features/assigned-exams/setLabel.js` + `__fixtures__/liveTitles.json` | new | 5 |
| `ree-tracker/src/features/assigned-exams/SetTitle.jsx` | new: label + series chip | 6 |
| `SetRow.jsx`, `admin/AdminSetRow.jsx`, `admin/ArrangeList.jsx`, `admin/AssignedExamsAdmin.jsx`, `AssignedExamsTab.jsx` | use the label | 6 |
| `ree-tracker-backend/src/services/sittingReview.js`, `ree-tracker/src/pages/SittingReview.jsx` | title on the review | 7 |
| `SimulatorActive.jsx`, `SimulatorDiagnostics.jsx`, `components/MockBoardAnalytics.jsx`, `components/ui/DataTable.jsx`, `NewExamLink.jsx`, `pages/BattleLobby.jsx` | label, two-line titles | 7 |
| `ree-tracker/src/store/slices.js`, `SetRow.jsx` | drop `useFlag`, drop `tag` | 8 |
| `docs/app-review-2026-12.md`, `FEATURES.md`, `docs/NEXT_STEPS.md`, the spec | docs | 8 |

---

### Task 1: Server — snapshot-bound paging with `me` beside the page

**Files:**
- Modify: `ree-tracker-backend/src/routes/leaderboardRoutes.js` (`/paginated` at ~line 250, `entryToAgent` at ~106,
  `liveFallbackPaginated` at ~345)
- Create: `ree-tracker-backend/tests/leaderboardPaginated.test.js`
- Modify: `ree-tracker-backend/tests/leaderboardStreak.test.js` (the `GET /leaderboard/paginated — the off-board self
  row` block, ~lines 95–125)

**Interfaces:**
- Produces: `GET /api/leaderboard/paginated?limit=<n>&cursor=<c>` →
  `{ success: true, items: Agent[], me: Agent | null, nextCursor: string | null, stale?: true }`.
  - Every `Agent` in `items` carries `rank: number`.
  - `me` (first page only, when the learner is not in `items`): today's `selfRow` shape,
    `{ ...Agent, isSelf: true, offBoard: true, rank: number | null, needed: number }`.
  - Cursor forms: `"<snapshotAt ms>:<last rank>"` on the snapshot path, `"live:<offset>"` on the live fallback. The
    client treats both as opaque.
- Module-private helper: `parseCursor(raw: string | undefined)` →
  `{ kind: 'none' } | { kind: 'snap', at: number, rank: number } | { kind: 'live', offset: number } | { kind: 'bad' }`.

- [ ] **Step 1: Write the failing tests** in `tests/leaderboardPaginated.test.js`. Build the app as
  `leaderboardStreak.test.js` does (express + `leaderboardRoutes`, `firebaseAuth` stub, `prisma` spies). Helper
  `entry(rank)` returns a `LeaderboardEntry`-shaped row with `userId: 'u' + rank`. `SNAP = new Date('2026-12-16T00:00:00Z')`,
  `findFirst` resolves `{ snapshotAt: SNAP }` unless a test says stale (`snapshotAt` 10 minutes old).

  ```js
  it('exactly 20 ranked: one page, every row carries its rank, nextCursor null', ...)
    // findMany → entry(1..20); expect body.items.map(a => a.rank) toEqual [1..20]; body.nextCursor toBeNull()
  it('21 ranked: page one ends with "<snapshot ms>:20", page two holds rank 21 only', ...)
    // first findMany → entry(1..21); expect body.nextCursor toBe `${SNAP.getTime()}:20`
    // second request with that cursor: expect findMany toHaveBeenLastCalledWith(objectContaining({ where: { rank: { gt: 20 } } }))
    // and body.items.map(a => a.uid) toEqual ['u21'], body.nextCursor toBeNull(), body.me toBeNull()
  it('a cursor from an older snapshot returns stale', ...)
    // cursor `${SNAP.getTime() - 45000}:20` → body toEqual { success: true, stale: true, items: [], me: null, nextCursor: null };
    // findMany not called
  it('a garbled cursor returns stale', ...)            // cursor 'abc'
  it('me sits beside the page, never inside items', ...)
    // findMany → entry(1..3); leaderboardEntry.findUnique → { rank: 27 }; requester UID not among them
    // expect body.items.some(a => a.uid === UID) toBe(false); body.me.uid toBe(UID); body.me.rank toBe(27)
  it('me is null when the learner is on the first page', ...)
  it('stale snapshot: the live list pages with live:<offset> cursors', ...)
    // user.findMany → 21 users; expect called with objectContaining({ skip: 0, take: 21,
    //   orderBy: [{ thetaRating: 'desc' }, { id: 'asc' }] }); body.nextCursor 'live:20'; body.items[0].rank 1
    // second request cursor 'live:20' → skip: 20; body.items[0].rank 21; body.nextCursor null when ≤ 20 come back
  it('fallback orders ties by id', ...)                // the orderBy above, asserted on its own
  it('a snapshot cursor while the snapshot is stale returns stale', ...)
  ```

- [ ] **Step 2: Run them to see them fail**

  Run: `cd ree-tracker-backend && npx vitest run tests/leaderboardPaginated.test.js`
  Expected: FAIL (no `rank` on rows, `nextCursor` is a bare rank, no `me`, the fallback ignores the cursor).

- [ ] **Step 3: Implement**
  - `entryToAgent` passes `rank: e.rank`. `toAgent` copies `rank` when the input has a number.
  - `/paginated`: parse the cursor. On a fresh snapshot, accept only `none`, or `snap` whose `at === snapshotAt.getTime()`;
    anything else replies stale (no `findMany`). Page with `where: { rank: { gt: cursor.rank ?? 0 } }`. Set
    `nextCursor` to `` `${snapshotAt.getTime()}:${lastRank}` `` when more remain. Look up `me` only when the cursor is
    `none` and the learner is not in `items`.
  - Stale snapshot: `kickRefresh()` as today, then `liveFallbackPaginated(req, res, limit, cursor)`. It accepts `none`
    or `live` (anything else: stale), reads `skip: offset, take: limit + 1`, orders by
    `[{ thetaRating: 'desc' }, { id: 'asc' }]`, numbers rows `offset + i + 1`, sets `nextCursor` to
    `` `live:${offset + limit}` `` or `null`, and follows the same `me` rule with `selfRow(userId)`.
  - The stale reply is `{ success: true, stale: true, items: [], me: null, nextCursor: null }`, status 200.

- [ ] **Step 4: Update `leaderboardStreak.test.js`**. Its paginated self-row tests read `res.body.me` where they read
  `res.body.items[0]`, and also assert `res.body.items.every((a) => a.uid !== UID)`.

- [ ] **Step 5: Run the leaderboard tests**

  Run: `cd ree-tracker-backend && npx vitest run tests/leaderboardPaginated.test.js tests/leaderboardStreak.test.js tests/leaderboardRefresh.test.js tests/leaderboardService.test.js`
  Expected: all PASS.

- [ ] **Step 6: Commit**

  ```bash
  git add ree-tracker-backend/src/routes/leaderboardRoutes.js ree-tracker-backend/tests/leaderboardPaginated.test.js ree-tracker-backend/tests/leaderboardStreak.test.js
  git commit -m "Rankings paging: snapshot-bound cursor, rank on every row, own row beside the page"
  ```

---

### Task 2: Client — follow the cursor, number rows by the server

**Files:**
- Modify: `ree-tracker/src/services/dbQueries.js` (`normalizeAgent` ~486, `fetchPaginatedLeaderboard` ~514)
- Create: `ree-tracker/src/features/exams/rankingsPaging.js`, `ree-tracker/src/features/exams/rankingsPaging.test.js`
- Modify: `ree-tracker/src/features/exams/RankingsTab.jsx` (load effect ~150, observer ~185, `retryRankings` ~214,
  rows ~290)
- Test: `ree-tracker/src/features/exams/examsTabs.test.jsx` (RankingsTab block ~276–390),
  `ree-tracker/src/services/leaderboardDay.test.js`

**Interfaces:**
- Consumes: Task 1's reply shape.
- Produces:
  - `fetchPaginatedLeaderboard(limit = 20, cursor = null)` →
    `Promise<{ agents: Agent[], me: Agent | null, nextCursor: string | null, stale: boolean }>`. On a failed request
    it resolves `{ agents: [], me: null, nextCursor: null, stale: false }`, as today.
  - `normalizeAgent` keeps `rank` (a number, else `null`) on every row, and keeps `offBoard` and `needed` as today.
  - `mergeByUid(prev: Agent[], next: Agent[]) → Agent[]`: `prev` in order, then each row of `next` whose `uid` is not
    already present.
  - Part C reuses `fetchPaginatedLeaderboard` and `mergeByUid` unchanged.

- [ ] **Step 1: Write the failing tests**
  - `rankingsPaging.test.js`:
    - `mergeByUid keeps order and drops uids already shown`: `mergeByUid([a1, a2], [a2, a3])` → uids
      `['a1', 'a2', 'a3']`.
    - `mergeByUid drops a uid repeated inside the new page`.
  - `leaderboardDay.test.js`: the reply `{ items: [{ uid: 'x', rank: 3 }], me: { uid: 'm', rank: 40, offBoard: true }, nextCursor: '1:20' }`
    resolves to `agents[0].rank === 3`, `me.rank === 40`, `nextCursor === '1:20'` and `stale === false`. A reply
    with `stale: true` resolves to `stale: true`.
  - `examsTabs.test.jsx`, using the block's existing IntersectionObserver stub and `fetchPaginatedLeaderboard` mock:
    - `RankingsTab: exactly 20 ranked users load one page and end`: the mock resolves 20 agents (`rank` 1–20) with
      `nextCursor: null`. After the observer fires, the mock has been called once and "End of list" shows.
    - `RankingsTab: 21 users fetch page two with the server's cursor`: page 1 has `nextCursor: 'c1'`. After the
      observer fires, the mock's last call is `(20, 'c1')`, and the 21st name shows exactly once.
    - `RankingsTab: a repeated uid on page two shows once`: `getAllByText('Ana R.')` has length 1.
    - `RankingsTab: rows show the server's rank`: rows with `rank` 7 and 8 render 7 and 8, not 1 and 2.
    - `RankingsTab: a stale reply keeps the rows and offers Refresh`: page 2 resolves `{ stale: true }`. The page 1
      rows stay, "Rankings updated" and a "Refresh" button show, and clicking Refresh calls the mock with `(20, null)`.
    - `RankingsTab: your own row from me leads the list with its rank`: `me` `{ uid: <current>, rank: 27,
      offBoard: true }`; the row reads 27 and is the first row.

- [ ] **Step 2: Run them to see them fail**

  Run: `cd ree-tracker && npx vitest run src/features/exams/rankingsPaging.test.js src/services/leaderboardDay.test.js src/features/exams/examsTabs.test.jsx`
  Expected: FAIL.

- [ ] **Step 3: Implement**
  - `dbQueries.js`: the new return shape and `rank` on every row.
  - `RankingsTab.jsx`, with state `rows`, `me`, `nextCursor` and `stale`:
    - `hasMore = nextCursor !== null && !stale`.
    - The first load and `retryRankings` set all four and clear `stale`.
    - The observer fetches `(PAGE, nextCursor)`. A stale reply sets `stale` and keeps `rows`; otherwise it sets
      `rows` to `mergeByUid(prev, agents)` and stores the new cursor.
    - Rows render `rank={agent.rank ?? null}`, keyed by `uid`.
    - `me` renders first while `rows` has no row with its uid.
    - `listRank` for `YourRankCard` is the current user's `rank` from `rows`, else `null`.
    - When `stale` is set, the list ends with "Rankings updated" and a small `Button` "Refresh" that calls
      `retryRankings`. "End of list" is hidden then.
    - Remove `offBoardLead`. `PAGE` stays 20 here; Part C changes it.

- [ ] **Step 4: Run the tests**

  Run: the Step 2 command, then `cd ree-tracker && npx vitest run src/pages/hubs.test.jsx`
  Expected: all PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add ree-tracker/src/services/dbQueries.js ree-tracker/src/services/leaderboardDay.test.js ree-tracker/src/features/exams/rankingsPaging.js ree-tracker/src/features/exams/rankingsPaging.test.js ree-tracker/src/features/exams/RankingsTab.jsx ree-tracker/src/features/exams/examsTabs.test.jsx
  git commit -m "Rankings: follow the server's cursor, merge by learner, show server ranks"
  ```

---

### Task 3: Backend — the learner's "seen" time

**Files:**
- Modify: `ree-tracker-backend/prisma/schema.prisma` (`model User`: add `assignedSeenAt DateTime?` after `createdAt`)
- Create: `ree-tracker-backend/prisma/migrations/20270116000000_user_assigned_seen_at/migration.sql`
- Modify: `ree-tracker-backend/src/services/assignedExams.js` (exports), `src/routes/assignedExamRoutes.js`
- Create: `ree-tracker-backend/tests/assignedExamSeen.test.js`

**Interfaces:**
- Produces:
  - `assignedExams.seenAtFor(userId: string) → Promise<Date>`: `assignedSeenAt`, else `createdAt`, else `new Date(0)`
    when there is no row.
  - `assignedExams.markSeen(userId: string) → Promise<{ seenAt: Date, previous: Date }>`. `previous` is
    `seenAtFor` read before the write. One `prisma.user.update` sets `assignedSeenAt: now`.
  - `GET /api/assigned-exams` → `{ items, seenAt: ISOString, sections, syllabus }`.
  - `POST /api/assigned-exams/seen` → `{ seenAt: ISOString, previous: ISOString }`.

- [ ] **Step 1: Write the failing tests** in `tests/assignedExamSeen.test.js`. Mount the routes as
  `assignedExamSittings.test.js` does (`makeApp`, `as(uid)`), with `prisma` spies.
  - `GET sends seenAt: the stored time`: `user.findUnique` → `{ assignedSeenAt: T1, createdAt: T0 }`;
    `body.seenAt === T1.toISOString()`.
  - `GET sends createdAt when the learner has never opened Assigned`: `{ assignedSeenAt: null, createdAt: T0 }` gives
    `T0`.
  - `POST /seen stamps now and returns the previous time`: `user.update` is called with
    `{ where: { id: 'ana' }, data: { assignedSeenAt: expect.any(Date) } }`; `body.previous === T1.toISOString()`;
    `new Date(body.seenAt) >= T1`.

- [ ] **Step 2: Run to see them fail**

  Run: `cd ree-tracker-backend && npx vitest run tests/assignedExamSeen.test.js`
  Expected: FAIL (`seenAt` undefined; `POST /seen` is 404).

- [ ] **Step 3: Implement**
  - Schema and migration. The migration adds the column, then stamps every existing user so the old sets stop being
    new:

    ```sql
    ALTER TABLE "User" ADD COLUMN "assignedSeenAt" TIMESTAMP(3);
    UPDATE "User" SET "assignedSeenAt" = CURRENT_TIMESTAMP;
    ```

  - Service functions as in Interfaces. The `GET /` handler reads `seenAtFor` in its existing `Promise.all`.
  - `router.post('/seen', handle('mark the exams seen', ...))`.

- [ ] **Step 4: Run the tests, then check the migration against the schema** on a throwaway local Postgres (16 is
  installed):

  Run: `cd ree-tracker-backend && npx vitest run tests/assignedExamSeen.test.js tests/assignedExamSittings.test.js tests/assignedExamSchedule.test.js tests/assignedExamPlacement.test.js`
  Expected: PASS.

  Run (from `ree-tracker-backend/`, against a scratch database started with `pg_ctlcluster` or `initdb` in the
  scratchpad): `DATABASE_URL=<scratch> npx prisma migrate deploy && DATABASE_URL=<scratch> npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
  Expected: exit code 0, "No difference detected." (the CI `backend-db` step).

- [ ] **Step 5: Commit**

  ```bash
  git add ree-tracker-backend/prisma/schema.prisma ree-tracker-backend/prisma/migrations/20270116000000_user_assigned_seen_at ree-tracker-backend/src/services/assignedExams.js ree-tracker-backend/src/routes/assignedExamRoutes.js ree-tracker-backend/tests/assignedExamSeen.test.js
  git commit -m "Assigned exams: store when a learner last opened the list"
  ```

---

### Task 4: Client — NEW clears once seen

**Files:**
- Modify: `ree-tracker/src/features/assigned-exams/examMath.js` (`newExams` ~79), `assignedExamsApi.js` (learner
  listing ~45–72), `ree-tracker/src/pages/Exams.jsx` (`useNewAssigned` ~48),
  `features/assigned-exams/NewExamLink.jsx`, `SetRow.jsx` (pill ~33–36), `AssignedExamsTab.jsx` (passes the flag)
- Test: `examMath.test.js`, `AssignedExamsTab.test.jsx`, `pages/hubs.test.jsx` (~74–78), a new
  `features/assigned-exams/NewExamLink.test.jsx`

**Interfaces:**
- Consumes: Task 3's `seenAt` on `GET` and `POST /seen`.
- Produces:
  - `availableAt(exam) → number` (ms): the later of `publishedAt` and `opensAt`; `0` when neither is set.
  - `isNewFor(exam, seenAt: string | Date | null) → boolean`: availability is `'open'`, `availableAt(exam) >
    Date.parse(seenAt)`, and `!isDone(exam)`. A null `seenAt` counts nothing as new (the server always sends one).
  - `newExams(items, seenAt) → exam[]`: `items.filter((e) => isNewFor(e, seenAt))`.
  - `listAssignedBoard()` resolves `{ items, sections, syllabus, seenAt }`. `seenAt` is what the server sent, the
    **previous** visit, and it drives the row pills.
  - `markAssignedSeen() → Promise<void>`: posts `/seen` and records the returned `seenAt` in the module.
    `badgeSeenAt(board) → string` is the later of `board.seenAt` and that recorded time. Exams' badge and Today's link
    count with `badgeSeenAt`, so a cached list doesn't bring the badge back within its 30 s.
  - `SetRow` gets a boolean `fresh` prop in place of its "not taken" test.

- [ ] **Step 1: Write the failing tests**
  - `examMath.test.js`:
    - `isNewFor: published after the seen time, open and not done` → true.
    - `isNewFor: published before the seen time` → false.
    - `isNewFor uses the later of publishedAt and opensAt`: `publishedAt` Monday, `opensAt` Saturday, seen Wednesday,
      availability `'open'` → true.
    - `isNewFor: a practice set with every item practised is not new` (`practised.answered === itemCount`) → false.
    - `isNewFor: taken timed is not new` (`mine` set) → false.
    - `isNewFor: upcoming or locked is not new`.
  - `NewExamLink.test.jsx`:
    - `shows nothing once the list has been seen`: the board mock resolves `seenAt` after every `publishedAt` →
      renders nothing.
    - `names the one new set`: one set published after `seenAt` → link text "New exam: Algebra · Test", using Task 5's
      label once that lands. Until then, assert `/New exam:/`.
  - `hubs.test.jsx`, `Assigned says how many posted exams are new to this learner`: mock `listAssignedBoard` with
    `seenAt` and items carrying `publishedAt`, two of them after `seenAt` → tab name "Assigned 2 new". Add:
    - `opening Assigned clears the badge and marks the list seen`: at `/exams?tab=assigned`, `markAssignedSeen` is
      called once after the list resolves, and the tab reads "Assigned".
  - `AssignedExamsTab.test.jsx`:
    - `a set published after the last visit shows New`;
    - `a set published before it shows no New pill`.

- [ ] **Step 2: Run to see them fail**

  Run: `cd ree-tracker && npx vitest run src/features/assigned-exams/examMath.test.js src/features/assigned-exams/NewExamLink.test.jsx src/pages/hubs.test.jsx src/features/assigned-exams/AssignedExamsTab.test.jsx`
  Expected: FAIL.

- [ ] **Step 3: Implement**
  - The helpers and API as in Interfaces.
  - `Exams.jsx`:
    - `useNewAssigned(active: boolean)` reads `listAssignedBoard()` and counts `newExams(items, badgeSeenAt(board))`.
    - When `active` (the Assigned tab is showing), after the list resolves it calls `markAssignedSeen()` and sets the
      count to 0 at once. A failed POST leaves the badge at 0 for this visit; the server keeps the old time.
  - `NewExamLink` uses `listAssignedBoard` and `badgeSeenAt`.
  - `SetRow`'s pill becomes: tries pill if `exam.mine`; else "Up next" if `next`; else "New" if `fresh`; else none.
  - `AssignedExamsTab` passes `fresh={isNewFor(exam, board.seenAt)}`.
  - Other `listAssignedExams()` callers (`SimulatorDiagnostics`) are unchanged.

- [ ] **Step 4: Run the tests**

  Run: the Step 2 command, plus `npx vitest run src/features/assigned-exams src/pages`
  Expected: all PASS.

- [ ] **Step 5: Commit**, with `FEATURES.md`'s Assigned exams line updated: "NEW counts sets that opened since you
  last looked; the badge clears when you open Assigned."

  ```bash
  git add ree-tracker/src/features/assigned-exams ree-tracker/src/pages/Exams.jsx ree-tracker/src/pages/hubs.test.jsx FEATURES.md
  git commit -m "Assigned exams: NEW means opened since your last look, and the badge clears"
  ```

---

### Task 5: `setLabel` — a set's name, worked out from its title

**Files:**
- Create: `ree-tracker/src/features/assigned-exams/setLabel.js`, `setLabel.test.js`,
  `__fixtures__/liveTitles.json`

**Interfaces:**
- Produces:
  - `setLabel(title: string) → { name: string, part: string | null, series: string | null, subject: 'MATH' | 'ESAS' | 'EE' | null }`.
  - `labelText(label) → string`: `` `${name} · ${part}` ``, or `name` alone.
  - Tasks 6 and 7 use only these two.

- [ ] **Step 1: Capture the fixture** with one read-only query (Supabase `execute_sql`):
  `SELECT title FROM "AssignedExam" ORDER BY title;`. Save the titles as a JSON array of strings (132 today). Titles
  only, with no ids or other columns.

- [ ] **Step 2: Write the failing tests**
  - A table test over the spec's rows:

    | title | name | part | series | subject |
    |---|---|---|---|---|
    | `Algebra - Test (MATH) CG2024A` | Algebra | Test | CG2024A | MATH |
    | `Calculus 2 - Practice Problems 1 (MATH) CG2024A` | Calculus 2 | Practice Problems 1 | CG2024A | MATH |
    | `Algebra - Topic Check (MATH)` | Algebra | Topic Check | null | MATH |
    | `EE Preboard 1 (EE) CG2024A` | EE Preboard 1 | null | CG2024A | EE |
    | `Math Weekly Exam 1 (MATH) CG2024A` | Math Weekly Exam 1 | null | CG2024A | MATH |
    | `Quantities/units/constants (EE) - Topic Check (EE)` | Quantities/units/constants (EE) | Topic Check | null | EE |
    | `D2026F Quiz No.1` | D2026F Quiz No.1 | null | null | null |
    | `P2026L Math 01 Evaluation Exam` | P2026L Math 01 Evaluation Exam | null | null | null |
    | `Fault Analysis – Test (EE) CG2024A` (en dash) | Fault Analysis | Test | CG2024A | EE |
    | `''` and `null` | `''` → name `''` | null | null | null |

  - `labelText`: "Algebra · Test" and "EE Preboard 1".
  - `every live title gets a non-empty name` (over the fixture). The same test also checks that for every title with a
    separator, `labelText` doesn't start with "Test", "Practice Problems" or "Topic Check".

- [ ] **Step 3: Run to see them fail**

  Run: `cd ree-tracker && npx vitest run src/features/assigned-exams/setLabel.test.js`
  Expected: FAIL (module not found).

- [ ] **Step 4: Implement `setLabel`.** The order matters, so it is fixed here:
  1. Collapse whitespace and trim.
  2. Take a trailing series, `/\s+([A-Z]{1,3}\d{4}[A-Z]?)$/`, off the end.
  3. Take a trailing subject tag, `/\s*\((MATH|ESAS|EE)\)$/i`, off the end. Record it as `subject`.
  4. Split once, at the first `/\s+[-–—]\s+/`. The left side is `name`; the right side is `part`.
  5. If step 3 found no tag, take one off the end of `part` the same way.
  6. If `name` came out empty, `name` is the trimmed original title.

  A tag inside `name` stays, so the EE and ESAS "Quantities" topics remain distinct.

- [ ] **Step 5: Run the tests**

  Run: the Step 3 command.
  Expected: PASS.

- [ ] **Step 6: Commit**

  ```bash
  git add ree-tracker/src/features/assigned-exams/setLabel.js ree-tracker/src/features/assigned-exams/setLabel.test.js ree-tracker/src/features/assigned-exams/__fixtures__/liveTitles.json
  git commit -m "Assigned exams: setLabel works out a set's name, part and series from its title"
  ```

---

### Task 6: Assigned exam screens use the label

**Files:**
- Create: `ree-tracker/src/features/assigned-exams/SetTitle.jsx`
- Modify: `SetRow.jsx` (~26, ~37–40), `admin/AdminSetRow.jsx` (~20, ~35), `admin/ArrangeList.jsx` (~51),
  `admin/AssignedExamsAdmin.jsx` (~52), `AssignedExamsTab.jsx` (Up next ~76; StartSheet `Modal` ~172–174),
  `examMath.js` (remove `shortTitle` and `SUBJECT_TAG`)
- Test: `AssignedExamsTab.test.jsx`, `admin/AssignedExamsAdmin.test.jsx`, `examMath.test.js` (drop the `shortTitle`
  tests)

**Interfaces:**
- Consumes: `setLabel`, `labelText` (Task 5).
- Produces: `<SetTitle title={string} as?={'p' | 'span' | 'h2'} id?={string} className?={string} />`. It renders
  `labelText(setLabel(title))` with `break-words`, then the series in a `Badge tone="neutral"` when present. The
  element passed as `as` holds the text, so `aria-labelledby` targets keep working.

- [ ] **Step 1: Write the failing tests**
  - `AssignedExamsTab.test.jsx`:
    - `rows name the topic and part`: a set titled "Algebra - Test (MATH) CG2024A" renders "Algebra · Test" and a
      "CG2024A" chip, and no text equal to "Test CG2024A".
    - `Up next names the set in full`: "Up next: Algebra · Test".
    - `the start sheet's heading is the set's name`: after Start, the dialog is named "Algebra · Test" and
      "Before you start" is visible as its small line.
  - `AssignedExamsAdmin.test.jsx`: `admin rows name the topic and part` (same assertion).
- [ ] **Step 2: Run to see them fail**

  Run: `cd ree-tracker && npx vitest run src/features/assigned-exams`
  Expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - Each listed `shortTitle(...)` becomes `<SetTitle>` or `labelText(setLabel(...))` for plain strings: the Up next
    line, `ArrangeList` and the admin names list.
  - Drop the 12 px full-title subline in `SetRow` and `AdminSetRow`; the label now carries the topic.
  - StartSheet: `title={labelText(setLabel(exam.title))}`, `eyebrow="Before you start"`.
  - Delete `shortTitle` once `grep -rn shortTitle ree-tracker/src` finds no caller.
- [ ] **Step 4: Run the tests**

  Run: `cd ree-tracker && npx vitest run src/features/assigned-exams src/pages`
  Expected: PASS.
- [ ] **Step 5: Commit**, with `FEATURES.md`: "Set names read 'Algebra · Test' with the series as a chip on every
  list."

  ```bash
  git add ree-tracker/src/features/assigned-exams FEATURES.md
  git commit -m "Assigned exams: rows, Up next and the start sheet lead with the set's full name"
  ```

---

### Task 7: The set's name on review, the exam screen, results, Past sittings, Today and battles

**Files:**
- Modify: `ree-tracker-backend/src/services/sittingReview.js` (the returned `session` object, ~221: add
  `title: cfg.assignedExamTitle || null`), `ree-tracker/src/pages/SittingReview.jsx` (`PageHeader` ~209),
  `features/board-simulator/SimulatorActive.jsx` (~120–152), `SimulatorDiagnostics.jsx` (~119),
  `components/MockBoardAnalytics.jsx` (`kindLabel` ~48 and its Past sittings column),
  `components/ui/DataTable.jsx` (~140), `features/assigned-exams/NewExamLink.jsx`, `pages/BattleLobby.jsx` (~266–267)
- Test: `ree-tracker-backend/tests/sittingReviewRoute.test.js`, `pages/SittingReview.test.jsx`,
  `SimulatorActive.test.jsx`, `components/MockBoardAnalytics.test.jsx`, `pages/BattleLobby.test.jsx`,
  `NewExamLink.test.jsx`

**Interfaces:**
- Consumes: `setLabel`, `labelText`, `SetTitle`.
- Produces:
  - The sitting review payload's `session.title: string | null`.
  - A `DataTable` column option `wrap: true`. Its phone-card cell uses `line-clamp-2 break-words` in place of
    `truncate`; other columns are unchanged.

- [ ] **Step 1: Write the failing tests**
  - `sittingReviewRoute.test.js`: `the review names the assigned set` (`config.assignedExamTitle` →
    `body.session.title`); `an ordinary mock has no title` → `null`.
  - `SittingReview.test.jsx`: `an assigned sitting's heading is the set's name`: level-1 heading "Algebra · Test", with
    a "CG2024A" chip.
  - `SimulatorActive.test.jsx`: the assigned header reads "Preboard · EE Preboard 1".
  - `MockBoardAnalytics.test.jsx`: the Past sittings row reads "Assigned · Algebra · Test".
  - `BattleLobby.test.jsx`: the assigned badge reads "Assigned: Algebra · Test", and its element has class
    `line-clamp-2`, not `truncate`.
  - `NewExamLink.test.jsx`: the link text element has `line-clamp-2`.
- [ ] **Step 2: Run to see them fail**

  Run: `cd ree-tracker-backend && npx vitest run tests/sittingReviewRoute.test.js` and `cd ree-tracker && npx vitest run src/pages/SittingReview.test.jsx src/features/board-simulator/SimulatorActive.test.jsx src/components/MockBoardAnalytics.test.jsx src/pages/BattleLobby.test.jsx src/features/assigned-exams/NewExamLink.test.jsx`
  Expected: FAIL.
- [ ] **Step 3: Implement**
  - `SittingReview` heading: `<SetTitle as="span">` of `session.title` when present, else today's
    `` `${kind} review` ``.
  - `SimulatorActive` and `SimulatorDiagnostics` show `labelText(setLabel(title))`.
  - `MockBoardAnalytics` builds its label the same way and marks that column `wrap: true`.
  - `NewExamLink` and `BattleLobby` swap `truncate` for `line-clamp-2 break-words`. `Badge` must allow wrapping
    there (`whitespace-normal text-left`).
- [ ] **Step 4: Run the tests**

  Run: both Step 2 commands.
  Expected: PASS.
- [ ] **Step 5: Commit**

  ```bash
  git add ree-tracker-backend/src/services/sittingReview.js ree-tracker-backend/tests/sittingReviewRoute.test.js ree-tracker/src/pages/SittingReview.jsx ree-tracker/src/pages/SittingReview.test.jsx ree-tracker/src/features/board-simulator ree-tracker/src/components/MockBoardAnalytics.jsx ree-tracker/src/components/MockBoardAnalytics.test.jsx ree-tracker/src/components/ui/DataTable.jsx ree-tracker/src/features/assigned-exams/NewExamLink.jsx ree-tracker/src/features/assigned-exams/NewExamLink.test.jsx ree-tracker/src/pages/BattleLobby.jsx ree-tracker/src/pages/BattleLobby.test.jsx FEATURES.md
  git commit -m "Set names on the review, the exam, results, Past sittings, Today and battles"
  ```

---

### Task 8: Invisible cleanup and the app review doc

**Files:**
- Modify: `ree-tracker/src/store/slices.js` (remove `useFlag`, lines ~70–71, once grep finds no import),
  `features/assigned-exams/SetRow.jsx` (remove the `tag` prop and its `Badge`)
- Create: `docs/app-review-2026-12.md`
- Modify: `docs/NEXT_STEPS.md` (one line for PR 1), and the spec: "Status: waiting for the owner's approval" becomes
  "Status: approved 2026-12-16". A3's "`sittingReview.js` already sends the title" becomes "`sittingReview.js` gains
  the title (Task 7)".

- [ ] **Step 1: Check before removing.** `grep -rn "useFlag\|tag=" ree-tracker/src --include=*.jsx --include=*.js`
  must show no caller of `useFlag` and no `tag=` on `<SetRow` (the `SetsPanel` `SetRow` is a different component).
- [ ] **Step 2: Remove both; run** `cd ree-tracker && npx vitest run src/store src/features/assigned-exams`. Expected:
  PASS.
- [ ] **Step 3: Write `docs/app-review-2026-12.md`** with the spec's Part E headings:
  - **Inventory:** each feature with its usage. The numbers come from read-only `count(*)` / `max(createdAt)` queries,
    run now and dated.
  - **Overlaps:** six timed-exam routes, the predictors, three handout stores.
  - **Ranked improvements:** carry over the spec's Approaches and the earlier improvement list.
  - **Free-tier headroom:** database MB, Render hours, Vercel, and what to do near each limit.
  - **Listed, not changed:** the duplicated reminder/keepalive scheduling.
  - No user-facing removals.
- [ ] **Step 4: Commit**

  ```bash
  git add ree-tracker/src/store/slices.js ree-tracker/src/features/assigned-exams/SetRow.jsx docs/app-review-2026-12.md docs/NEXT_STEPS.md docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md
  git commit -m "Remove unused useFlag and SetRow tag; add the December app review"
  ```

---

### Task 9: Verify everything, then open the PR

- [ ] **Step 1: Frontend**

  Run, from the repo root:

  ```bash
  npm run test --workspace=ree-tracker
  npm run lint:ratchet --workspace=ree-tracker
  npm run build --workspace=ree-tracker
  npm run check:bundle --workspace=ree-tracker
  npm run check:sw --workspace=ree-tracker
  ```

  Expected: every test passes; the ratchet reports 0 errors and no new warnings; the build succeeds; the bundle check
  prints OK under 700 kB; the service-worker check prints OK.
- [ ] **Step 2: Backend**

  Run: `cd ree-tracker-backend && DATABASE_URL=postgres://x@localhost/x npx vitest run`, plus the Task 3 Step 4
  migrate-diff command.
  Expected: every test passes; "No difference detected."
- [ ] **Step 3: Look check.** Use Playwright at 375 px and 1280 px against Vite with stubbed replies (the proof-page
  pattern in `docs/NEXT_STEPS.md` 0i), and screenshot four screens:
  - Exams with the badge, and the badge cleared;
  - Assigned rows with labels;
  - the start sheet;
  - Rankings with 21 users and with the stale prompt.

  Expected: no horizontal overflow, titles wrap to at most two lines. Send the screenshots to the owner.
- [ ] **Step 4: Push and open the PR**
  - Push: `git push -u origin claude/admiring-ride-u25u72`.
  - Open the PR with `gh api repos/VariaresDree/ree-tracker-fullstack/pulls -f head=claude/admiring-ride-u25u72 -f base=main -f title="Fix rankings paging, clear NEW on Assigned, full set names" -F body=@<body file>`.
  - The body follows the PR template's headings and ends with the PR footer lines.
  - Then ask the owner whether to watch it.
