# Assigned exams round — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Admin › Assigned exams a place to import, proofread and publish verified sets, and make Exams › Assigned (list, timed sitting, results) fit a module set.

**Architecture:** Express 5 + Prisma 7 (Postgres) backend, React 19 + Vite + Tailwind v4 frontend, `@ree/shared` for rules both sides share. Assigned sets keep question ids; timed sittings run in the shared Board Simulator engine (`retake.kind === 'assigned'`), untimed ones in Practice.

**Tech Stack:** vitest + supertest (backend, Prisma mocked with `vi.spyOn`), vitest + Testing Library (frontend), Playwright for looks.

**Spec:** `docs/superpowers/specs/2026-12-01-assigned-exams-round-design.md`

## Global Constraints

- Never commit a pack or any handout text: the repository is public. `.coachg/`, `*.pack.json`, `packs/` are ignored.
- Migrations are additive only (none planned this round).
- Boot bundle is at ~96.5% of its 700 kB budget: new screens load lazily (`React.lazy`) from the admin page.
- Copy: short sentences, plain words, no letter names for choices in learner text (choices are shuffled).
- `FEATURES.md` is updated in the same commit as any feature change (CLAUDE.md rule).
- Backend tests: `cd ree-tracker-backend && DATABASE_URL=postgresql://x:x@localhost:5432/x npx vitest run <file>`.
- Frontend tests: `cd ree-tracker && npx vitest run <file>`.

## Review Focus

1. A pack whose set creation fails half-way (e.g. second set's title taken by a concurrent import) — expect nothing written, questions included.
2. Editing a 5- or 6-choice question in `QuestionEditModal` — expect every choice kept, key in its slot.
3. A pack of 600 questions with long explanations near the 2 MB body limit — expect a 413 that names the pack, not images.
4. An unfinished mock board in `ree_sim_cache` when a learner starts a timed assigned set — expect a choice, never a silent wipe.
5. A learner with thousands of answers opening Exams › Assigned — `practised` must come from one indexed query, not per set.

---

## PR 1

### Task 1: Housekeeping (Part A)

**Files:** delete `.coachg/`; modify `.gitignore`, `docs/agents/cloud-module-session.md`, `docs/module-packs.md`.

- [ ] `git rm -r .coachg`; add `.coachg/`, `*.pack.json`, `packs/` to `.gitignore`.
- [ ] cloud-module-session.md step 2: topic names from `ree-tracker/src/config/constants.js` (live names) or the dry run; step 5: when `gh gist create` is refused (session bound to the repository), hand the file over as a download for Import pack › File.
- [ ] module-packs.md: a "Topic Check sets from the bank" section (exact bank text so the import reuses the question; `updateExplanations: true`; a key that differs from the bank's refuses the pack; titles `<Topic> - Topic Check (<SUBJ>)`).
- [ ] Commit `chore: keep handout text out of the public repo; packs by download`.

### Task 2: Import pack — sets inside the transaction, one notice per import

**Files:** `ree-tracker-backend/src/services/{modulePack,assignedExams}.js`; test `tests/modulePack.test.js`, `tests/assignedExamAnnounce.test.js`.

**Interfaces:**
- Produces: `assignedExams.create(input, userId, { tx, quiet } = {})` — `tx` is the Prisma client to use (default `prisma`), `quiet: true` skips `announce`.
- Produces: `assignedExams.announceMany(exams)` — one push per learner naming every open set: title `New sets from your reviewer` (one set: today's wording), body `3 sets: A · B · C. Take them on Exams › Assigned.`
- `prepare(input, prior, client = prisma)` reads the questions through `client`.

- [ ] Test: `writes the questions and the sets in one transaction` — `$transaction` called once with a function; `examCreate` called through `tx`.
- [ ] Test: `writes nothing when a set can't be created` — make `assignedExam.create` reject on the 2nd call; expect the `$transaction` promise to reject and the route to answer 500 with nothing reported created.
- [ ] Test: `a published pack sends one notice per learner` — 2 sets, 2 device tokens → `sendToUser` called twice (once per learner), body names both titles.
- [ ] Implement: `importPack` runs `prisma.$transaction(async (tx) => { createMany chunks; explanation updates; sets via create(..., { tx, quiet: true }) }, TX_OPTS)`, then `invalidateAll()`, then `announceMany(made.filter(published))` (not awaited).
- [ ] Update the test mock: `$transaction` → `(arg) => typeof arg === 'function' ? arg(prisma) : Promise.all(arg)`.
- [ ] Run `tests/modulePack.test.js tests/assignedExamAnnounce.test.js tests/assignedExams.test.js`: PASS. Commit.

### Task 3: Checker and server agree; 413 for packs; PUT saves type

**Files:** `scripts/check-module-pack.js`, `src/services/modulePack.js`, `server.js`, `src/routes/questionRoutes.js`; tests `tests/modulePack.test.js`, `tests/questionRoutes.authz.test.js` (or a new `tests/questionUpdate.test.js`).

- [ ] Test (checker): a repeat inside one set is a warning (`checkPack(...).warnings`), not a problem; two sets with one title is a problem `Two sets are named "X".`
- [ ] Test (server): same two cases through `/import-pack` dry run.
- [ ] Implement: `checkPack` returns `{ problems, warnings, summary }`; CLI prints warnings and still exits 0 with `OK: ready to import.` when only warnings.
- [ ] `server.js` 413: when `req.path` ends with `/import-pack`, say `That pack is too large to send at once (over 2 MB). Split it into two packs.`
- [ ] Test: `PUT /api/questions/:id` with `{ type: 'conceptual', fixedExplanation: 'new' }` writes `type` and `explanationStatus: 'PENDING'`; with no explanation change, `explanationStatus` stays undefined.
- [ ] Implement in the route's `prisma.question.update` data. Commit.

### Task 4: Proofread and richer results data

**Files:** `src/services/assignedExams.js`, `src/routes/adminAssignedExamRoutes.js`; test `tests/assignedExamSittings.test.js` (results) and a new `tests/assignedExamProof.test.js`.

**Interfaces:**
- Produces: `GET /api/admin/assigned-exams/:id/proof` → `{ exam, items: [{ n, question: ADMIN_QUESTION_SELECT row, stats: { answered, correct, pct, topWrong: { text, count } | null } | null, problems: string[] }] }` in exam order. `problems` = `explanationProblems(fixedExplanation, answer)` + `the key is none of its choices` when `matchOption` fails.
- Produces: `results(id)` adds `items[].topWrong` (most-picked wrong `selectedAnswer` on first sittings), `items[].n` (position in the exam), and `notTaken: [{ userId, displayName }]` (role USER, active in the last 30 days, no tagged sitting).

- [ ] Tests for both shapes (mock `$queryRaw` per SQL; assert `topWrong` picks the most common wrong text, `n` follows `questionIds`).
- [ ] Implement with one grouped query over `QuestionAttempt` (`sessionId = ANY(firstIds)` grouped by `questionId, selectedAnswer, isCorrect`).
- [ ] Commit.

### Task 5: Question editor keeps 2–6 choices

**Files:** `ree-tracker/src/features/library/{editSlots.js,editSlots.test.js,QuestionEditModal.jsx}`.

**Interfaces:** `slotCount(question) -> 4..6` (`max(4, min(6, options.length))`); `answerSlotOf(q)`, `slotsOf(q, at)`, `distractorSlots(at, n)`, `withAnswer`, `withDistractor` take the count from the question.

- [ ] Test: a 6-choice question keeps all 6 through `withDistractor(q, at, 4, 'x')`; `distractorSlots(2, 6)` is `[0,1,3,4,5]`; a 3-choice question still pads to 4.
- [ ] Implement; the modal renders `n - 1` wrong-option inputs and letters A–F. Commit.

### Task 6: Import pack screen

**Files:** `features/assigned-exams/admin/PackImport.jsx` (+ new `PackItems.jsx`), `PackImport.test.jsx`, `examMath.js` (`groupProblems`).

**Interfaces:** `groupProblems(problems) -> [{ ref: string|null, lines: string[] }]` — `Item 12: …` lines grouped under `12`, the rest under `null` first.

- [ ] Tests: the segmented source (Link / File / Paste) shows one input; problems render grouped (`Item 12` heading, its lines); the item list renders stems and marks the key; "Problems only" filters to items with problems; the done card has a Proofread link per set.
- [ ] Implement. Busy state on all three sources. Commit.

### Task 7: Proofread view

**Files:** new `features/assigned-exams/admin/ProofreadSet.jsx` (+ test), `AssignedExamsAdmin.jsx` (`?proof=<id>`, a Proofread button on each row), `assignedExamsApi.js` (`getAdminExamProof(id)`).

- [ ] Tests: items in exam order with "Item n"; key marked; explanation rendered by `ExplanationBody`; filters All / Has a problem / Under 50% right; Edit opens `QuestionEditModal` and a save re-fetches.
- [ ] Implement. Commit.

### Task 8: Results, list and builder polish

**Files:** `ExamResults.jsx` (+test), `AssignedExamsAdmin.jsx` (+test), `ExamBuilder.jsx` (+test).

- [ ] Results: order toggle (Hardest first / In exam order, using `n`); "Most picked wrong" line per item; "Not taken yet" list.
- [ ] List: rows show `shortTitle(exam.title, g.name)` with the full title as visible small text when it differs; module card "Publish all" / "Unpublish all" (sequential `setAdminExamStatus`, one toast).
- [ ] Builder: `useBlocker`-free guard — Back asks to confirm when the form is dirty; inline errors under Title / Time / items instead of toast-only; "Move to #" number input on each picked row.
- [ ] Tests for each; commit.

### Task 9: Verify, document, PR 1

- [ ] Full backend + frontend tests, `npm run lint:ratchet`, `npm run build`, `npm run check:bundle`, `npm run check:sw` (in `ree-tracker`).
- [ ] Playwright screenshots (375 px and 1280 px) of Import pack (preview), Proofread and Results with stubbed fetch.
- [ ] FEATURES.md (Assigned exams admin section), docs/NEXT_STEPS.md (new 0l section). Push; open PR 1.

## PR 2

### Task 10: Learner list — practised, last try, resume

**Files:** backend `assignedExams.listForLearner` (+test); `AssignedExamsTab.jsx`, `examMath.js` (+tests).

**Interfaces:** `mine: { attempts, best, first, lastSessionId, lastAt } | null`; `practised: { answered, right } | null` (one `$queryRaw` over `QuestionAttempt` for the user and every listed question id, latest answer per question). `savedSitting()` reads `ree_sim_cache` → `{ examId, endsAt } | null`.

### Task 11: Exam screen — guard, Leave, title, navigator filter

**Files:** `pages/BoardSimulator.jsx`, `useSimulatorEngine.js`, `SimulatorActive.jsx`, `components/exam/ExamNavigator.jsx` (+tests).

### Task 12: Results for a set

**Files:** `SimulatorDiagnostics.jsx` (+test), backend `RUN_SELECT` (+subtopicId), `sittingReview.js` (title), `pages/SittingReview.jsx`.

### Task 13: Small fixes, offline list, verify, PR 2

**Files:** `examMath.js` (dead code), `AssignedExamsTab.jsx` (a11y, expand), `vite.config.js` (NetworkFirst `/api/assigned-exams`), FEATURES.md, NEXT_STEPS.md.

(Tasks 10–13 get their step lists when PR 1 is in review; their interfaces are fixed above.)
