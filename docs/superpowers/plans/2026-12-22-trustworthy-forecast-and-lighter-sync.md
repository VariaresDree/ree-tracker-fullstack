# Trustworthy forecast and lighter syncing: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give learners a forecast that beats a coin flip and stays steady, cut practice traffic about tenfold, and fix
the bugs the 2026-12-22 audit found.

**Architecture:** The forecast stops reading the running ability estimate and uses the Rankings method (first tries,
recent ones most) on its own difficulty scale. Practice holds answers on the device and sends them in groups. One
grouped query replaces four whole-bank scans. Seven pull requests, merged and checked one at a time.

**Tech Stack:** React 19 + Vite 8 PWA, Zustand + IndexedDB; Express 5 + Prisma 7 on Render; Supabase Postgres 17;
`@ree/shared` (CommonJS); Vitest, Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-trustworthy-forecast-and-lighter-sync-design.md`

## Global Constraints

- **Only the forecast changes method.** Rankings, Readiness, the Ability trend, the placement test and practice levels
  keep theirs. Placement ability estimates and rank scores are identical before and after.
- **No answer is ever lost** to make syncing lighter.
- **No migration, paid service, always-on process or new dependency.** Free tiers only.
- **Production database: read-only.** Any write needs the owner's explicit yes. Never run `migrate:taxonomy`.
- **The repository is public.** No learner's name or data, no handout content, no packs. Per-learner figures go in
  `.coachg/` only.
- **Each side must work with the other side's previous version.**
- **First download stays under 700,000 bytes** (687,465 now).
- **`FEATURES.md` changes in the same commit** as the behaviour it describes, with no contradicting sentence left.
- **Interface:** components from `src/components/ui`, CSS-variable colours, plain words in sentence case.
- **Test first:** every bug gets a test that fails before its fix.
- **Git:** one branch per pull request, cut from the latest `main`. Never a bare `git stash`. Commits end with
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- **Commands**, from the repository root:
  - FE = `npm run test --workspace=ree-tracker --`
  - BE = `DATABASE_URL=postgresql://localhost:5432/dummy npm run test --workspace=ree-tracker-backend --`

## Review Focus

- **The phone kills the app mid-practice.** Reopened, the waiting answers send within 15 seconds and are recorded once.
  Pinned in Task 11 (`a restored queue with no running practice sends at the next check`).
- **Someone signs out, or another account signs in, while answers are held.** They are never sent as the wrong person.
  Pinned in Task 11 (`signing out while holding`).
- **A learner leaves practice and resumes it.** Holding starts again, and no answer is recorded twice. Pinned in
  Task 11 (`resuming a saved session holds again`).
- **A count is running while an admin edits the bank, or approves questions in bulk.** The old number isn't kept for 30
  minutes. Pinned in Task 15 (`a scan that began before an edit is not kept`, `bulk approval clears the counts`).
- **A learner with no counted answers at all.** All three subjects show 55 to 65% with the label, and nothing breaks.
  Pinned in Tasks 5 and 6.

## Finishing each pull request

The last task of each pull request ends with "Finish the pull request". That means:

1. Run every check:
   ```bash
   npm run lint:ratchet --workspace=ree-tracker
   npm run test --workspace=ree-tracker
   DATABASE_URL=postgresql://localhost:5432/dummy npm run test --workspace=ree-tracker-backend
   VITE_BACKEND_URL=http://localhost:5000 npm run build --workspace=ree-tracker
   npm run check:bundle --workspace=ree-tracker && npm run check:sw --workspace=ree-tracker
   npm run audit:all
   ```
   Expected: 0 lint errors, no failing test, first download under 700,000 bytes, all audits OK.
2. A fresh reviewer reads the whole diff against the spec. Fix what it finds and rerun the checks.
3. Push and open the pull request (What, Why, How, Checks, After deploy). CI must be green, including the database and
   signed-in browser tests, which only run there.
4. **Merging deploys the app, so each merge waits for the owner's yes.**
5. After deploy, do that pull request's check and report it before starting the next one.

## Files

| File | Responsibility |
|---|---|
| `ree-tracker-backend/src/services/forecastAbility.js` (new) | First tries to per-subject and overall ability, for the forecast only |
| `ree-tracker-backend/scripts/forecastPreview.js` (new) | Old against new for the owner's approval |
| `ree-tracker-backend/src/services/telemetrySteps.js` (new) | The named steps of saving a batch |
| `ree-tracker-backend/src/services/bankCounts.js` (new) | One grouped scan, three sets of numbers |
| `ree-tracker/src/store/syncSlice.js` (new) | The answer queue and everything that sends it |
| `ree-tracker/src/store/syncBatch.js` (new) | Pure rules: which answers go together, and when a held batch is due |

---

## Pull request 1: Security updates (`claude/security-updates`)

### Task 1: Compatible package fixes

**Files:** Modify `package-lock.json`, and a workspace `package.json` only if a fix needs it.

- [ ] **Step 1: Record the starting point**
  Run `npm audit --json > <scratchpad>/audit-before.json` and `grep -c '"node_modules/@rolldown/binding-' package-lock.json`.
  Expected: 5 critical findings (65 in all on 2026-12-22) and `15`.
- [ ] **Step 2: Fix in a clean copy.** Copy the root and workspace `package.json` files, `package-lock.json` and
  `packages/shared` to a new empty folder in the scratchpad, with no `node_modules`. There, run
  `npm audit fix --package-lock-only`. No `--force`. Copy the changed files back.
- [ ] **Step 3: Check the lockfile.** The `grep` from Step 1 must print `15` or more, with none of the
  original 15 missing, and
  `git diff --stat` must list only lockfile and `package.json` changes.
- [ ] **Step 4: Install and test.** Run `npm ci`, then the full checks. Expected: the same test counts as the baseline
  (5,382 frontend, 3,050 backend) or more, all passing.
- [ ] **Step 5: List what is left.** Run `npm audit`. For each critical or high entry still there, write its reason in
  the pull request. The expected ones are `firebase` (server-only part the browser doesn't use), `katex` and
  `remark-math` (major versions), and `pdfjs-dist` (pull request 7). Anything else: stop and report it.
- [ ] **Step 6: Commit** `Security updates: every compatible package fix`

### Task 2: Limit requests before reading them

**Files:** Modify `ree-tracker-backend/server.js` (about lines 206 to 240). Test `ree-tracker-backend/tests/serverOrder.test.js` (new).

`server.js` starts listening when it is loaded, so the test reads its source. `/uploads` is above the limiter in effect
today and must stay unlimited.

- [ ] **Step 1: Write the failing test**
  ```js
  const src = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const at = (s) => { const i = src.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
  it('limits requests by address before reading their bodies, and leaves uploaded files alone', () => {
    expect(at("app.use('/uploads'")).toBeLessThan(at('app.use(globalLimiter)'));
    expect(at('app.use(globalLimiter)')).toBeLessThan(at('app.use(express.json('));
  });
  ```
- [ ] **Step 2: Run** BE `tests/serverOrder.test.js`. Expected: FAIL on the second line.
- [ ] **Step 3: Reorder** to cors, helmet, `/uploads`, `globalLimiter`, `express.json({ limit: '2mb' })`, routes. Move
  the lines with their comments and change nothing in them.
- [ ] **Step 4: Run** the test again. Expected: PASS.
- [ ] **Step 5: Commit** `Limit requests by address before reading their bodies`
- [ ] **Step 6: Finish the pull request.** After deploy: sign in, open one page in each tab, and open a battle lobby.

---

## Pull request 2: The forecast (`claude/forecast-first-tries`)

### Task 3: Faster ability estimate, same answer

**Files:** Modify `ree-tracker-backend/src/engine/rankScore.js`. Test `ree-tracker-backend/tests/rankScore.test.js`.

**Interfaces:** Produces `eapEstimate(responses) → { theta, se, n }`, unchanged from outside.

- [ ] **Step 1: Write the test that pins today's answer.** Copy the current loop into the test file as
  `eapOneByOne(responses)`. Build 300 responses from a fixed list of `b` in `[-1, 0, 1]`, both results and varied
  weights, then assert:
  ```js
  expect(fast.theta).toBeCloseTo(slow.theta, 9);
  expect(fast.se).toBeCloseTo(slow.se, 9);
  expect(fast.n).toBe(300);
  ```
  Add `counts model evaluations`: spy on `p3pl` through `vi.spyOn(require('../src/engine/irt'), 'p3pl')`, reached as
  `irt.p3pl` in `rankScore.js`, and expect at most `6 * 161` calls.
- [ ] **Step 2: Run** BE `tests/rankScore.test.js`. Expected: the call-count test FAILS (48,300 calls).
- [ ] **Step 3: Implement.** Before the grid loop, group responses by `a|b|c|correct` and sum their weights (a
  non-finite weight counts as 1, as now). `n` stays `responses.length`.
- [ ] **Step 4: Run** `tests/rankScore.test.js tests/rankScores.test.js`. Expected: PASS.
- [ ] **Step 5: Commit** `Rank estimate: add up identical items once`

### Task 4: The forecast's difficulty scale and an exact score curve

**Files:** Modify `ree-tracker-backend/src/engine/forecast.js`, `src/services/rankScores.js`,
`src/services/referenceFormCache.js`. Test `tests/forecast.test.js`, `tests/rankScores.test.js`,
`tests/referenceFormCache.test.js`.

**Interfaces — Produces:**
- `forecastItemParams(q) → { a, b, c }` in `engine/forecast.js`: like `irt.itemParams`, except that without a stored
  `irtB`, difficulty 1, 2, 3 gives `b` = `-0.1, 0, 0.3`.
- `buildTccGrid(items)`: an item may carry `n`, how many questions it stands for (default 1).
- `toResponses(rows, now, params = itemParams)` in `rankScores.js`.
- `buildForms(rows, params = itemParams)`, `getTccBySubject()` (current scale, for the placement test) and
  `getForecastCurves()` (new scale) in `referenceFormCache.js`. Both getters return `{ Mathematics, ESAS, EE }`.

- [ ] **Step 1: Write the failing tests**
  ```js
  // forecast.test.js
  expect([1, 2, 3].map((difficulty) => forecastItemParams({ difficulty }).b)).toEqual([-0.1, 0, 0.3]);
  expect(forecastItemParams({ difficulty: 1, irtA: 1.2, irtB: 0.7, irtC: 0.25 })).toEqual({ a: 1.2, b: 0.7, c: 0.25 });
  expect(forecastItemParams({ difficulty: null })).toEqual(itemParams({ difficulty: null }));
  // One weighted item equals the same item repeated.
  const [easy, hard] = [{ a: 1, b: -1, c: 0.2 }, { a: 1, b: 1, c: 0.2 }];
  buildTccGrid([{ ...easy, n: 3 }, { ...hard, n: 1 }])
    .forEach((v, i) => expect(v).toBeCloseTo(buildTccGrid([easy, easy, easy, hard])[i], 12));
  // rankScores.test.js: the default is untouched, a caller can pass its own.
  expect(toResponses([row('a', { difficulty: 1 })], NOW).Mathematics[0].b).toBe(-1);
  expect(toResponses([row('a', { difficulty: 1 })], NOW, forecastItemParams).Mathematics[0].b).toBe(-0.1);
  ```
  In `referenceFormCache.test.js`, with `prisma.$queryRaw` mocked to return grouped rows carrying `n`:
  - `one query serves both scales`: `getTccBySubject()` then `getForecastCurves()` makes 1 call.
  - `two loads give the same numbers`: `_reset()` between them, `toEqual`.
  - `counts every question`: 900 easy and 100 complex Math give the curve of that exact mix (the old cap was 400).
  - `a failed load falls back and is not kept`: reject once, then expect the average-item curve and a second query.
- [ ] **Step 2: Run** the three files. Expected: FAIL (`forecastItemParams is not a function`).
- [ ] **Step 3: Implement.** `load()` becomes one query, and the cache keeps both scales from it. Remove `SAMPLE` and
  `PER_SUBJECT_MAX`; keep the 10 minutes, the single flight and the fallback.
  ```sql
  SELECT "subject", "irtA", "irtB", "irtC", "difficulty", COUNT(*)::int AS "n"
  FROM "Question" WHERE "isFlagged" = false
  GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 3, 4, 5
  ```
- [ ] **Step 4: Run** the three files and `tests/diagnosticRoutes.test.js tests/irtEngine.test.js`. Expected: PASS, with
  no edit to the last two.
- [ ] **Step 5: Commit** `Forecast difficulty scale, and a score curve from every live question`

### Task 5: The forecast reads first tries

**Files:** Create `ree-tracker-backend/src/services/forecastAbility.js`. Modify `src/routes/forecastRoutes.js`
(`computeForUser`), `src/engine/forecast.js`, the comment at `prisma/schema.prisma:1077`, `FEATURES.md` (Adaptive
Engine: the forecasting model and the History trend). Test `tests/forecastAbility.test.js` (new), `tests/forecast.test.js`,
`tests/forecastCacheRoute.test.js`.

**Interfaces:**
- Consumes `firstTries(userId, now)`, `toResponses(rows, now, params)`, `eapEstimate`, `forecastItemParams`,
  `getForecastCurves()`, `getSyllabusWeights()`.
- Produces `forecastAbility(rows, now, weights) → { ability: { theta, se }, subjects: { Mathematics, ESAS, EE } }`, each
  subject `{ theta, se, answered }`. Pure.
- Produces `subjectForecasts.subjects[s].answered` in the forecast payload, present only when the caller supplied it.
- `MODEL_VERSION = 'v3-first-tries'`.

- [ ] **Step 1: Write the failing tests**
  - `nothing answered: neutral, wide, answered 0`:
    `expect(forecastAbility([], NOW, W).subjects.EE).toEqual({ theta: 0, se: 1, answered: 0 })` for all three subjects.
  - `overall is board-weighted`: with W = 0.25, 0.30, 0.45, `ability.theta` equals the weighted sum of the subjects'
    `theta`, and `ability.se` equals `Math.sqrt(Σ w² se²)`, both to 9 decimals.
  - `a repeat doesn't move it`: the same rows plus a later, correct retry of one question give an equal result.
  - `a subject with no answers projects 55 to 65`: `buildForecast` with a curve of 22 easy, 63 core, 15 complex gives
    `expected` within 55 to 65 for each subject, a finite pass chance, and a `bindingSubject`.
  - In `forecastCacheRoute.test.js`: the payload has `modelVersion: 'v3-first-tries'`, and
    `prisma.userAbility.findMany` is **not** called. Replace its `'v2-prc'` fixtures; keep one test where a `v2-prc`
    snapshot is recomputed.
- [ ] **Step 2: Run** the three files. Expected: FAIL (module not found).
- [ ] **Step 3: Implement.** In `computeForUser`, `firstTries` replaces the `user` and `userAbility` reads inside the
  same `Promise.all`, so it costs no extra round trip. Snapshot columns stay as they are.
- [ ] **Step 4: Update `FEATURES.md`.** Name the model `v3-first-tries`; say it counts graded first tries from the last
  180 days, half weight every 60 days, on every live question, and that history restarts with the version. Remove the
  "1,500-item random sample" and "global θ" wording. `grep -n "v2-prc" FEATURES.md` must print nothing.
- [ ] **Step 5: Run** the three files. Expected: PASS.
- [ ] **Step 6: Commit** `Forecast from first tries, recent ones most`

### Task 6: The card says when there is no evidence

**Files:** Modify `ree-tracker/src/features/analytics/TrajectoryCard.jsx`, `FEATURES.md` (Analytics & Forecasting). Test
`ree-tracker/src/features/analytics/TrajectoryCard.test.jsx`.

**Interfaces:** Consumes `subjects[s].answered` (number, or missing from an older server).

- [ ] **Step 1: Write the failing tests**
  ```js
  // answered: 0 for ESAS, 40 for the others
  expect(screen.getAllByText('No first tries counted yet: average assumed')).toHaveLength(1);
  // answered missing on all three (older server)
  expect(screen.queryByText(/No first tries counted yet/)).toBeNull();
  // description
  expect(screen.getByText(/It counts your first try at each question, recent ones most\./)).toBeInTheDocument();
  ```
  Also `all three at 0`: three labels, and the card still renders. Replace the `'v2-prc'` fixtures.
- [ ] **Step 2: Run** FE `src/features/analytics/TrajectoryCard.test.jsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `SubjectRow`, a `text-xs text-muted2` line under the row's name and number, only when
  `data.answered === 0`. Append the sentence to `ABOUT_TRAJECTORY`.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Look at it.** Open the card at 375 px and at full width, in light and dark. Go through the
  `ui-ux-pro-max` checklist: contrast 4.5:1, no sideways scroll, the label read by a screen reader. Take screenshots.
- [ ] **Step 6: Commit** `Forecast card: say when a subject has no first tries`

### Task 7: The owner's preview, then the gate

**Files:** Create `ree-tracker-backend/scripts/forecastPreview.js`. Test `ree-tracker-backend/tests/forecastPreview.test.js`.

**Interfaces — Produces:**
- `score(days) → { logLoss, averageError, movement, answers, errorDays }`, where a day is
  `{ who, answers: [{ p, correct }], projected }`. `averageError` is in points and uses days with 20 or more answers.
  `movement` is the mean change in `projected` between one `who`'s consecutive days.
- `compare(learner, bank, weights, now) → { name, before, after }`, each side
  `{ pass, average, subjects: { Mathematics, ESAS, EE }, leverage }`.
- Command line: `node scripts/forecastPreview.js ../.coachg/forecast-rows.json`, writing
  `../.coachg/forecast-preview.md`.

- [ ] **Step 1: Write the failing test** on a hand-worked case:
  ```js
  const day = (n, right, projected) => ({ who: 'a|Math', projected,
    answers: Array.from({ length: n }, (_, i) => ({ p: 0.5, correct: i < right })) });
  const s = score([day(20, 12, 60), day(4, 4, 63)]);
  expect(s.logLoss).toBeCloseTo(0.6931, 4);
  expect(s.averageError).toBeCloseTo(10, 6);   // only the 20-answer day: 50% expected, 60% scored
  expect(s.movement).toBeCloseTo(3, 6);
  expect([s.answers, s.errorDays]).toEqual([24, 1]);
  ```
- [ ] **Step 2: Run** BE `tests/forecastPreview.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement**, calling the real `updateTheta`, `forecastAbility`, `buildForms` and `buildForecast`.
  - "Before" uses the stored abilities (a subject without its own uses the overall one with `se` of at least 1) and the
    current scale.
  - The three goal figures replay history as the spec describes: each learner and subject, each day predicted from
    earlier answers only, once there are 30 or more first answers. The old side feeds repeats through `updateTheta` one
    at a time. `projected` uses a fixed mix of 22% easy, 63% core, 15% complex.
  - The read-only export query sits in the file's header comment. For each learner: name, stored overall and
    per-subject abilities, and every graded attempt, repeats included, as
    `[question index, subject, minutes, correct, difficulty]`. For the bank: the grouped counts from Task 4.
- [ ] **Step 4: Run** the test. Expected: PASS. **Commit** `Script: compare the old and new forecast`
- [ ] **Step 5: Produce the preview.** Run the query through the Supabase connection (read-only), save the rows to
  `.coachg/`, and run the script. `git status` must not list anything under `.coachg/`.
  Expected: near 0.66, 11.2 points and 1.7 a day. Report the figures either way.
- [ ] **Step 6: Finish the pull request**, with the deepest review. The pull request shows only totals, no learner.
- [ ] **Step 7: OWNER'S GATE.** Give the owner the table and the three figures. **Do not merge without their yes.** A
  missed target doesn't decide it; they do.
- [ ] **Step 8: After deploy:** three learners' live forecasts match the table, allowing for answers since.

---

## Pull request 3: Tidy the sync code (`claude/sync-code-tidy`)

Moves code and changes no behaviour. **Existing tests pass without edits, other than import paths.**

### Task 8: The queue gets its own file

**Files:** Create `ree-tracker/src/store/syncSlice.js`. Modify `ree-tracker/src/store/useStore.js`.

**Interfaces — Produces:**
- `createSyncSlice(set, getStore)`: state `syncStatus`, `syncQueue`, `pendingWrites`, `deadLetters`; actions
  `recordAttempt`, `scheduleDebouncedFlush`, `flushQueueToCloud`, `canAttemptSync`, `resetSyncBackoff`,
  `queuePendingWrite`, `quarantineWrite`, `flushPendingWrites`, `retryDeadLetter`, `discardDeadLetter`.
- `cancelDebouncedFlush()`, used by `endSession`.
- `resetSyncRuntime()`: cancels the timer, forgets sends in flight, resets the back-off. Used by `resetStore`.
- `recoverMirror(state)`: the `ree_pending_sync` merge from `onRehydrateStorage`.
- `OFFLINE_MIRROR_KEY`.

- [ ] **Step 1: Run** FE `src/store src/hooks` and note the number passing.
- [ ] **Step 2: Move the code** with its comments. `useStore.js` spreads `...createSyncSlice(set, getStore)`. The saved
  fields (`partialize`) and the storage key don't change. Remove `stageAttemptTelemetry` (nothing calls it) and say so
  in the pull request.
- [ ] **Step 3: Run** the same tests. Expected: the same number passing, with `git diff --stat` showing no test file.
- [ ] **Step 4: Commit** `Move the answer queue out of useStore`

### Task 9: Saving a batch reads as named steps

**Files:** Create `ree-tracker-backend/src/services/telemetrySteps.js`. Modify `src/services/telemetryService.js`.

**Interfaces — Produces**, each taking the transaction `db` first:
- `saveSession(db, { … })`: the owner-scoped update, then create.
- `saveActivity(db, { userId, rows, today }) → { firstToday: boolean }`
- `nextStreak(db, { userId, user, firstToday }) → number`
- `saveTopics(db, { userId, rows })`: topic counts, then mastery.
- `saveReviewCards(db, { userId, rows })`
- `saveAbility(db, { userId, user, rows, streak, today }) → { theta, se }`

- [ ] **Step 1: Run** BE `tests/telemetry*.test.js tests/masteryBackfill.test.js tests/srsEngine.test.js` and note the
  number passing.
- [ ] **Step 2: Move the code.** `recordAttempts` keeps the user-row lock, the duplicate check, the transaction and the
  chunk loop. The steps run in today's order, the lock first.
- [ ] **Step 3: Run** the same tests. Expected: the same number, no test file edited.
- [ ] **Step 4: Commit** `Name the steps of saving a batch`
- [ ] **Step 5: Finish the pull request.** After deploy: answer a few practice questions and check that totals, streak
  and topic counts move as before.

---

## Pull request 4: Lighter syncing (`claude/lighter-sync`)

### Task 10: Every answer carries its own session

**Files:** Create `ree-tracker/src/store/syncBatch.js`. Modify `ree-tracker/src/store/syncSlice.js`,
`ree-tracker/src/hooks/useSyncLifecycle.js` (`onHide`). Test `ree-tracker/src/store/syncBatch.test.js` (new),
`src/store/useStore.syncIntegrity.test.js`, `src/hooks/useSyncLifecycle.test.jsx`.

**Interfaces — Produces** in `syncBatch.js`:
- `nextBatch(queue, current, max = TELEMETRY_BATCH_MAX) → { sessionId, mode, targetSubject, items } | null`. Takes the
  oldest answer's session and that session's answers, in order, up to `max`. Answers without a session use `current`
  (`{ sessionId, mode, targetSubject }`). `sessionId` is null when there is none, and the caller makes one, as today.
- `toWire(item)`: the item without `sessionId`, `mode`, `targetSubject`, and with `clientAttemptId: item.id`.
- Store action `dropSent(ids: Set<string>)`: removes those answers from the queue.

- [ ] **Step 1: Write the failing tests**
  ```js
  const q = [{ id: 'a1', sessionId: 'A', mode: 'ACTIVE_REVIEW', targetSubject: 'EE' },
             { id: 'b1', sessionId: 'B', mode: 'ACTIVE_REVIEW', targetSubject: 'ESAS' },
             { id: 'a2', sessionId: 'A', mode: 'ACTIVE_REVIEW', targetSubject: 'EE' }];
  const b = nextBatch(q, { sessionId: 'B', mode: 'ACTIVE_REVIEW', targetSubject: 'ESAS' });
  expect([b.sessionId, b.targetSubject, b.items.map((i) => i.id)]).toEqual(['A', 'EE', ['a1', 'a2']]);
  expect(nextBatch([{ id: 'old' }], { sessionId: 'B', mode: 'ACTIVE_REVIEW', targetSubject: 'EE' }).sessionId).toBe('B');
  expect(nextBatch([], {})).toBeNull();
  expect(toWire(q[0])).toEqual({ id: 'a1', clientAttemptId: 'a1' });
  ```
  In the store: `answers left from an earlier session are filed under it` (two sessions give two requests, each with
  its own `sessionId` and its own idempotency key), and `a failed send keeps every answer and retries with the same key`.
  On hide: `one request per session, 100 answers in all`, and `answers the server confirmed leave the queue`; a failed
  or unanswered request leaves them there.
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement.** `recordAttempt` stamps the three fields from the current session. `flushQueueToCloud` and
  `onHide` both build requests with `nextBatch` and `toWire`. The copy in `localStorage` stays as it is.
- [ ] **Step 4: Run** them again. Expected: PASS.
- [ ] **Step 5: Commit** `File each answer under the session it was given in`

### Task 11: Practice holds its answers

**Files:** Modify `ree-tracker/src/store/syncBatch.js`, `src/store/syncSlice.js`, `src/store/useStore.js` (`resetStore`),
`src/store/slices.js`, `src/hooks/useSyncLifecycle.js`, `src/features/active-recall/useReviewSession.js`, `FEATURES.md`
(Exam & Practice Modes). Test `src/store/useStore.practiceHold.test.js` (new), `src/hooks/useSyncLifecycle.test.jsx`,
`src/features/active-recall/useReviewSession.test.js`.

**Interfaces — Produces:**
- `practiceBatchDue(queue, now = Date.now()) → boolean`: true at 10 answers, or when the oldest is 5 minutes old. An
  unreadable or future `createdAt` counts as due, so nothing waits forever.
- Store fields, never saved to the device: `practiceHold` and `refreshOwed`, both false at start and in `resetStore`.
- `holdPractice()`.
- `releasePractice({ refreshed = false } = {})`: stops holding, clears `refreshOwed` when `refreshed`, and flushes if
  answers are waiting.

**Rules:**
- `recordAttempt` schedules a send unless holding and not due.
- The 15-second check skips answers while holding and not due. It still sends `pendingWrites`.
- Coming back online sends at once, holding or not. Hiding the app sends at once.
- A successful send sets `refreshOwed`, and so does `dropSent`. The lifecycle has one reload rule, which replaces the
  "syncing, then synced" watch: when `refreshOwed`, not holding and `syncStatus === 'synced'`, clear it and call
  `syncDashboardStats` once.

- [ ] **Step 1: Write the failing tests**
  - `practiceBatchDue`: 9 fresh answers false, 10 true; one answer aged 4 min 59 s false, 5 min true; `createdAt`
    missing or one hour ahead true.
  - Store, with fake timers: `9 answers wait and the 10th sends`; `outside practice an answer still sends after 1.5
    seconds`; `signing out while holding` (queue empty, `practiceHold` false, nothing sent afterwards, and a new
    account's first answer sends normally).
  - Lifecycle: `the 15-second check doesn't send held answers early, but does send waiting writes`; `after 5 minutes the
    check sends them`; `coming back online sends them`; `a restored queue with no running practice sends at the next
    check`; `no reload while holding, one after`.
  - `20 answers 36 seconds apart`: at most 3 calls to `/api/analytics/telemetry-bulk` and at most 1 reload. With the
    session record that is 5 requests against the target of 6.
  - Practice: starting and `resuming a saved session holds again`; ending calls `syncDashboardStats` once and
    `releasePractice({ refreshed: true })`; a failed end releases without `refreshed`; ending with nothing answered
    releases; leaving releases before it ends the session, also when nothing new was answered; leaving after a resume
    records only the new answers.
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement.** In `useReviewSession.js`:
  - call `holdPractice()` right after both `startStoreSession` calls;
  - in `endSession`, replace the `getAnalyticsProfile` merge with `await syncDashboardStats(currentUser.uid)`, the
    reload everything else uses, and release in `finally`;
  - in the leave handler, release first for any active session, then carry on as now.
- [ ] **Step 4: Update `FEATURES.md`:** practice saves every 10 answers or 5 minutes, and when it ends, is left or the
  app is hidden.
- [ ] **Step 5: Run** the three files, then all of `src/store src/hooks src/features/active-recall`. Expected: PASS.
- [ ] **Step 6: Check the signed-in browser tests.** `grep -n "Practice\|practice" ree-tracker/e2e-authed/*.ts`. Any test
  that answers in practice and then expects a server number must end or leave the session first.
- [ ] **Step 7: Commit** `Practice sends answers in groups`

### Task 12: The badge doesn't call held answers unsent

**Files:** Modify `ree-tracker/src/components/OfflineStatusBadge.jsx`, `FEATURES.md`. Test
`src/components/OfflineStatusBadge.test.jsx`, `src/components/LogoutConfirm.test.jsx`.

- [ ] **Step 1: Write the failing tests:** online and holding 4 answers shows no "waiting to sync"; online, holding, 4
  answers and 1 waiting write shows "1 waiting to sync"; offline and holding 4 shows "4 waiting to sync"; online and
  holding 12 shows "12 waiting to sync"; the log-out warning counts 4 while holding 4.
- [ ] **Step 2: Run** both files. Expected: the first two FAIL.
- [ ] **Step 3: Implement.** Leave `syncQueue` out of the count when online, `practiceHold`, and fewer than 10 are waiting.
  Don't touch `LogoutConfirm`, `DataSettings` or `OfflineSyncSettings`: they use the true number.
- [ ] **Step 4: Run** both files. Expected: PASS. **Commit** `Badge: don't count answers held on purpose`

### Task 13: Adaptive sets count each answer once

**Files:** Modify `ree-tracker/src/features/active-recall/useReviewSession.js` (`pickAdaptive`),
`ree-tracker-backend/src/schemas/examSchemas.js` (`nextItemSchema`), `ree-tracker-backend/src/routes/examRoutes.js`
(`/next-item`). Test `useReviewSession.test.js`, `ree-tracker-backend/tests/nextItemRoute.test.js`.

**Interfaces:** `sessionAttempts[]` gains optional `unsent: boolean`.

- [ ] **Step 1: Write the failing tests**
  - App: with q1 sent and q2 still in `syncQueue`, `fetchNextItem` receives
    `[{ questionId: 'q1', isCorrect: true, unsent: false }, { questionId: 'q2', isCorrect: false, unsent: true }]`.
  - Server: `saved answers aren't counted again`: with every attempt `unsent: false`, `ability` equals the saved level.
    `an app that sends no mark behaves as before`: `ability` equals `updateTheta(saved, all pairs)`. `topics still spread
    over all of them`: both questions' topics are passed to the picker and both ids are excluded.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement.** The app marks an answer unsent when its question is in `syncQueue`. The server folds only
  attempts where `a.unsent !== false`. An older server ignores the extra field, because the schema drops unknown keys.
- [ ] **Step 4: Run** both files. Expected: PASS. **Commit** `Adaptive sets: don't count a saved answer twice`

### Task 14: Streaks across midnight, and skipped answers reported

**Files:** Modify `packages/shared/src/streak.js`, `ree-tracker-backend/src/services/telemetrySteps.js`
(`saveActivity`, `nextStreak`), `src/routes/analyticsRoutes.js` (`/telemetry-bulk`), `FEATURES.md`. Test
`ree-tracker/src/test/sharedContract.test.js` and `ree-tracker-backend/tests/sharedContract.test.js` (where
`longestStreak` is tested), `tests/telemetrySessionOwnership.test.js`, `tests/telemetrySteps.test.js` (new),
`tests/integration/routes.dbtest.js`.

**Interfaces:**
- Produces `currentRun(days: string[]) → number` in `@ree/shared` (both entries already export the whole file): the run
  of consecutive days ending on the latest one. Ignores order, duplicates and malformed days.
- `saveActivity` now returns `{ addedDay: boolean }`: true when any day in the batch had no answers before.

- [ ] **Step 1: Write the failing tests**
  ```js
  expect(currentRun(['2026-12-22', '2026-12-20', '2026-12-21', '2026-12-21'])).toBe(3);
  expect(currentRun(['2026-12-22', '2026-12-20'])).toBe(1);
  expect(currentRun(['2026-12-31', '2027-01-01'])).toBe(2);
  expect(currentRun([])).toBe(0);
  ```
  - `a session across midnight keeps both days`: a batch saved on the 22nd holding answers from the 21st and 22nd, with
    the 20th already recorded and a stored streak of 1, writes `globalStreak: 3`. Today it writes 2.
  - `a late batch for yesterday joins the run`: today already recorded, yesterday arrives now, and the streak recounts.
  - `the same day again leaves the streak alone`: no extra calendar read, `Math.max(stored, 1)`.
  - `/telemetry-bulk` with one unknown question replies `skipped: 1`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** When a day was added, read the learner's `ActivityLog` dates after the update and store
  `currentRun(dates)`. Add `skipped: result.skipped` to the reply. `effectiveStreak` doesn't change.
- [ ] **Step 4: Run** them, plus `tests/leaderboardStreak.test.js tests/reminders.test.js`. Expected: PASS.
- [ ] **Step 5: Commit** `Streak from the study calendar, and report skipped answers`
- [ ] **Step 6: Finish the pull request**, with the deepest review. Ask the reviewer to try to lose or duplicate an
  answer.
- [ ] **Step 7: After deploy,** with read-only queries: new saves carry several answers, and one finished session's
  answered count equals its recorded answers.

---

## Pull request 5: Faster bank counts (`claude/bank-counts`)

### Task 15: One scan for every count

**Files:** Create `ree-tracker-backend/src/services/bankCounts.js`. Modify `src/services/questionBankCache.js`,
`src/services/reviewService.js` (`approveBulk`), `src/routes/metadataRoutes.js` (`/vault`), `src/routes/readinessRoutes.js`,
`src/routes/questionRoutes.js` (`/stats`), `FEATURES.md`. Test `tests/bankCounts.test.js` (new),
`tests/integration/bankCounts.dbtest.js` (new), `tests/bankCacheScope.test.js`, `tests/hotEndpointCaches.test.js`,
`tests/reviewServiceBulkRetry.test.js`.

**Correction to the design:** it says every question edit already clears the counts. Bulk approval doesn't. With a
30-minute life that would show, so it is fixed here.

**Interfaces — Produces:**
- `getBankCounts() → Promise<{ vault: Record<string, number>, topicCount: number, stats: { total, math, esas, ee } }>`
- `questionBankCache.load(key, ttlMs, fn)`: returns the kept value, or runs `fn` once for everyone waiting. It keeps the
  result only if `invalidateAll()` hasn't run since `fn` started, and never keeps a failure. `get`, `set` and the
  5 minutes for `pack-manifest` stay.

- [ ] **Step 1: Write the failing tests**
  - Shapes, from mocked grouped rows: hidden questions count in `stats` and nowhere else; two questions sharing a linked
    topic but not a subtopic count as one topic; a missing subtopic is `EE_Uncategorized`; "Math" and "Mathematics" both
    count in `math`; a subject with an unlisted spelling counts in `total` only.
  - `one scan serves all three`: `/vault`, `/stats` and `/readiness` together make 1 grouped query.
  - `a scan that began before an edit is not kept`: start `load`, call `invalidateAll()`, resolve; the next call scans.
  - `kept for 30 minutes`: 29 minutes later no query, 31 minutes later one.
  - `bulk approval clears the counts`: `approveBulk` that publishes calls `invalidateAll()`.
  - `every file that changes questions is accounted for`: scan `src/` for `question.(create|createMany|update|updateMany|
    delete|deleteMany)` and `UPDATE "Question"`. Compare with a list in the test giving each file and why it is safe:
    clears the cache itself, runs behind the `questionRoutes` or `configRoutes` hook, or changes no counted field. A new
    file fails the test.
  - Database test (CI): seed hidden questions, linked topics and both spellings, then assert each of the three equals
    the query it replaces, copied into the test.
- [ ] **Step 2: Run** the unit files. Expected: FAIL.
- [ ] **Step 3: Implement** with one query, keeping today's spelling lists for `stats`:
  ```sql
  SELECT q."subject", q."subtopic", t."name" AS "topic", q."isFlagged", COUNT(*)::int AS "n"
  FROM "Question" q LEFT JOIN "Topic" t ON t."id" = q."topicId"
  GROUP BY 1, 2, 3, 4
  ```
- [ ] **Step 4: Run** them. Expected: PASS. **Commit** `One scan for the Library, topic and bank counts`

### Task 16: "Refresh counts" refreshes the counts

**Files:** Modify `ree-tracker-backend/src/routes/metadataRoutes.js` (`/vault/resync`),
`ree-tracker/src/features/library/useVaultGrid.js`, `FEATURES.md` (Library & admin). Test
`ree-tracker-backend/tests/bankCacheScope.test.js`, `ree-tracker/src/features/library/useVaultGrid.test.js`.

**Interfaces:** `useVaultGrid()` still returns `resyncVaultMetadata`, now `() => Promise<void>`: clears the counts on the
server, reads both sets again and updates the screen. `QuestionBank.jsx`, `LibraryOverview.jsx` and `ReviewQueue.jsx`
don't change. The button is only on the admin page already.

- [ ] **Step 1: Write the failing tests.** Server: an admin's request calls `invalidateAll()` and answers 200; a
  learner's gets 403 and clears nothing. App: after `resyncVaultMetadata()`, `serverStats` and `vaultMetadata` hold the
  new numbers; if the request fails, it rejects, so the existing "Refresh failed." shows.
- [ ] **Step 2: Run** both files. Expected: FAIL.
- [ ] **Step 3: Implement** with `requireAdmin` from `middlewares/roleMiddleware`.
- [ ] **Step 4: Run** both files. Expected: PASS. **Commit** `Refresh counts: clear and reload them`
- [ ] **Step 5: Finish the pull request.** After deploy: the Library's four totals and one topic match a read-only count.

---

## Pull request 6: Small fixes (`claude/small-fixes`)

### Task 17: The ability chart shows the newest days

**Files:** Modify `ree-tracker-backend/src/routes/analyticsRoutes.js` (`thetaHistory`, about line 156). Test
`tests/analyticsDashboardConcurrency.test.js`.

- [ ] **Step 1: Write the failing test:** the query asks for `orderBy: { recordedAt: 'desc' }, take: 120`; given rows
  newest first, the reply lists them oldest first.
- [ ] **Step 2: Run** it. Expected: FAIL. **Step 3:** change the order and reverse before mapping. **Step 4: Run** it.
  Expected: PASS.
- [ ] **Step 5: Commit** `Ability chart: load the newest 120 study days`

### Task 18: A blank is not evidence

**Files:** Modify `ree-tracker-backend/src/services/telemetryHelpers.js` (`mapAttemptRows`, `orderedObservationsByTopic`),
`src/services/telemetrySteps.js` (`saveReviewCards`), `src/services/masteryRollups.js` (`HISTORY_SELECT`,
`foldUserMastery`), `FEATURES.md` (topic mastery, spaced review, Gauntlet). Test `tests/telemetryMapping.test.js`,
`tests/telemetryHelpers.test.js`, `tests/telemetrySteps.test.js`, `tests/masteryBackfill.test.js`,
`tests/examGradeRoute.test.js`.

**Rule:** a row whose `selectedAnswer` is `''` is a blank. `null` means not recorded, and still counts as today.

- [ ] **Step 1: Write the failing tests**
  - Mapping, for a mock blank (`{ blank: true }`), a battle blank as `battleLifecycle.js` sends it, and a Gauntlet blank
    (`{ userAnswer: '' }`): each gives `_serverGraded: false`, `isCorrect: false`, `selectedAnswer: ''`.
  - Mastery: `[right, blank, right]` gives the observations `[true, true]`; a topic with only blanks isn't in the result,
    so its `pMastery` and `masteryN` aren't written.
  - Review cards: a blank makes no card and doesn't move an existing one.
  - Topic counts: a blank still adds 1 to `attempts` and 0 to `correct`.
  - Rebuild: `foldUserMastery` on `[right, blank]` gives `attempts: 2, correct: 1, masteryN: 1`; on blanks only,
    `pMastery: null, masteryN: 0`, as live saving leaves it.
  - `the Gauntlet score still counts a blank as wrong`: `/exams/grade` with 9 right and 1 blank gives 9 of 10.
- [ ] **Step 2: Run** the files. Expected: FAIL.
- [ ] **Step 3: Implement.** Existing rows aren't rebuilt and existing cards stay.
- [ ] **Step 4: Run** the files, plus `tests/rankScores.test.js tests/srsEngine.test.js`. Expected: PASS.
- [ ] **Step 5: Commit** `Blanks don't change ability, mastery or review cards`
- [ ] **Step 6: Finish the pull request.** After deploy: the most active learner's ability chart ends on their latest
  study day.

---

## Pull request 7: PDF viewer upgrade (`claude/pdfjs-6`)

### Task 19: `pdfjs-dist` 5 to 6

**Files:** Modify `ree-tracker/package.json`, `package-lock.json`, and only if version 6 needs it
`src/components/PdfCanvasViewer.jsx`, `src/features/library/readPdfText.js`, `scripts/pdfWasmPlugin.js`,
`vite.config.js`. Test `PdfCanvasViewer.test.jsx`, `readPdfText.test.js`, `src/test/pdfWasm.test.js`.

- [ ] **Step 1: Read the release notes** for every 6.x version. List what changed for the parts used here:
  `getDocument`, `isEvalSupported: false`, `wasmUrl`, the worker file, `getTextContent`, and the three `.wasm` files.
- [ ] **Step 2: Upgrade** to the version `npm audit` names (6.5.438 or later 6.x), in a clean copy as in Task 1. The
  `16` platform entries must still be there. `isEvalSupported: false` already does nothing in 5.7.284, so don't rely on it.
- [ ] **Step 3: Run** the three tests, then the build. Expected: PASS, and `dist/pdfjs-wasm/` holds `jbig2.wasm`,
  `openjpeg.wasm` and `qcms_bg.wasm`, or the names version 6 uses.
- [ ] **Step 4: Open real files** in the built app: a handout, a scanned PDF, and one of My files. Scanned pages must not
  be blank, and the console must show no error.
- [ ] **Step 5: Check the goal.** `npm audit` shows no critical or high advisory in a package the live app uses, except
  those explained in Task 1.
- [ ] **Step 6: Commit** `PDF viewer: pdfjs-dist 6`
- [ ] **Step 7: Finish the pull request.** CI runs `handoutsViewer`, `myFiles` and `pdfExtraction`. After deploy: open a
  handout and an uploaded PDF.

---

## After the last pull request

### Task 20: Record the round

- [ ] Fill in the spec's goals table with measured figures, from read-only queries over the first days after deploy:
  answers per save, requests per practice set, forecast movement.
- [ ] Add a section to `docs/NEXT_STEPS.md`: what shipped, what is still owed (recheck the difficulty scale once ESAS and
  EE have 1,000 first tries; `history:archive` with the owner's go-ahead; reminders as the next round).
- [ ] Update the memory note for this round.
