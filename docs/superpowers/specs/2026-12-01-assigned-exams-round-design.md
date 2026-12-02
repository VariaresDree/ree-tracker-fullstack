# Plan: Assigned exams — verified sets for every topic, and a better admin + exam experience

## Context

The owner is reviewing for the REE April 2027 board and wants the app to track, test, assess and analyse the whole
review. This round covers **Assigned exams**: the admin side (Admin › Assigned exams) and the learner side (Exams ›
Assigned, the timed exam, its results). It also fills those exams with checked questions for every Math, ESAS and EE
topic.

What exists today (from the repo and from read-only queries of the live database, 2026-12-01):
- **Sets:** assigned sets exist only for Mathematics: Trigonometry, Analytic Geometry 1 and 2, Algebra (a test and a
  practice set each) and "D2026F Quiz No.1".
- **Banks:** ESAS and EE have no sets, although their banks hold about 9,000 items with explanations in the layout.
- **Use:** only 2 timed tries have been taken on any assigned set.
- **Algebra:** its 340 Coach G items still show the short explanations (average 192 characters). The re-done
  explanations pack (NEXT_STEPS 0j) was never imported.
- **Import route:** content enters through module packs: `docs/agents/cloud-module-session.md` (the prompt),
  `docs/module-packs.md` (the recipe), `ree-tracker-backend/scripts/check-module-pack.js` (the checker),
  `ree-tracker-backend/src/services/modulePack.js` (the import).

Blockers found:
- **No handouts:** no module files reached the session, and the Google Drive connector refused to read files.
- **No gists:** this session's GitHub access covers only the one repository, so `gh gist create` is refused.
- **Handout text is public:** commit dfc65a5 put 348 Coach G Algebra items into the public repo, in `.coachg/all.json`
  and `.coachg/payload.json`.

## The owner's decisions (2026-12-01)

- **Handouts:** attached in chat, one module or a few at a time.
- **Topics with no handout:** "Topic Check" sets built from the existing bank, with every key solved again.
- **`.coachg/`:** deleted from now on, and ignored by git. Old commits keep it; history is not rewritten.
- **Code:** packs never touch the app's code. UI/UX work goes in pull requests.

## My calls (the owner can overrule any of them)

- **Pack delivery:** a downloadable file (SendUserFile from the scratchpad), uploaded in Import pack › File.
  Gists are refused here. Packs are never written inside the repo.
- **Approach for the exam screen:** keep the shared Board Simulator engine. Teach it about assigned sets (title, results,
  resume) instead of building a separate exam runner: mock boards and battles already rely on the engine and its tests.
- **One branch:** all work goes on `claude/admiring-ride-u25u72` (the session's rule).
  - PR 1 holds parts A and B.
  - PR 2 holds part C. It is opened from the same branch once PR 1 is merged; if PR 1 is still open, part C is added to
    it as more commits.
- **Topic names:** packs use the live Topic names (`ree-tracker/src/config/constants.js`), not `prcTaxonomy.js`.
  The live table uses the curriculum names, such as "Electric Circuits 1".

---

## Part A — Housekeeping (PR 1)

- **Remove handout text:** `git rm -r .coachg`, then add `.coachg/`, `*.pack.json` and `packs/` to `.gitignore`, so
  handout text can't be committed by accident again.
- **`docs/agents/cloud-module-session.md`:**
  - When `gh gist create` is refused, the pack is handed over as a download.
  - Topic names come from the live list (`ree-tracker/src/config/constants.js`) or from the dry run.
- **`docs/module-packs.md`:** describe "Topic Check" sets built from the bank (part D3), and update the done/waiting
  table as packs go live.

## Part B — Admin › Assigned exams (PR 1)

Files: `ree-tracker/src/features/assigned-exams/admin/{AssignedExamsAdmin,PackImport,ExamBuilder,ExamResults}.jsx`,
`features/library/{QuestionEditModal.jsx,editSlots.js}`, backend `services/{modulePack,assignedExams}.js`,
`routes/{adminAssignedExamRoutes,questionRoutes}.js`, `scripts/check-module-pack.js`, `server.js`.

1. **Bug fixes found while mapping:**
   - The question editor keeps only 4 choices (`editSlots.js:10`), so saving a 5- or 6-choice pack item drops choices.
     Allow 2–6.
   - `PUT /api/questions/:id` (`questionRoutes.js:547`) ignores `type`. It should save it, and set `explanationStatus`
     back to PENDING when the explanation changes, as pack updates do.
2. **Import pack is all or nothing, sets included:** `modulePack.js:166` creates sets after the question transaction.
   Move set creation into the same transaction: give `assignedExams.create` an optional `tx` client.
3. **One notice per import:** today each published set pushes to every learner. Send one push per import instead
   ("3 new sets: Calculus 1 Test, …"), using `announce` with a list.
4. **Checker and server agree** (`check-module-pack.js` vs `modulePack.js`):
   - A repeat inside a set is a warning in both.
   - A title used twice in one pack is a problem in both.
   - The 413 message for a large pack names packs, not images (`server.js:389`).
5. **Import pack screen** (`PackImport.jsx`):
   - One input at a time (Link / File / Paste segmented), with a busy state on all three.
   - Problems grouped by item ("Item 12: the key is not a choice").
   - A **preview of the items** as learners will see them: stem, choices with the key marked, explanation folded.
     Rendered with `LatexRenderer` and `ExplanationBody`, with a "Problems only" filter.
   - The done card links to each new set's Proofread and Results.
6. **Proofread a set** (new view, `?proof=<id>` in `AssignedExamsAdmin`): every item in exam order.
   - Each item shows its stem, its choices with the key marked, and the explanation rendered as learners see it.
   - Once learners have taken the set: first-try % correct and the most-picked wrong choice (from
     `QuestionAttempt.selectedAnswer`).
   - An Edit button (reuses `QuestionEditModal`).
   - Filters: Low % correct, Explanation missing a part (`explanationProblems` from `modulePackSchemas.js`). This is
     where the owner checks keys and explanations.
7. **Results** (`ExamResults.jsx` + `assignedExams.results`):
   - a "Most-picked wrong choice" column;
   - an "In exam order / Hardest first" toggle;
   - a "Not taken yet" list of learners.
8. **List and builder:**
   - Admin rows use `shortTitle` inside module cards, as learners' cards do.
   - A module card's More menu gets **Publish all / Unpublish all**.
   - The builder gets an unsaved-changes guard on Back, inline field errors instead of toast-only validation, and a
     "Move to #" box beside up/down.

## Part C — Exams › Assigned, the exam, its results (PR 2)

Files: `features/assigned-exams/{AssignedExamsTab.jsx,examMath.js,assignedExamsApi.js}`, `pages/BoardSimulator.jsx`,
`features/board-simulator/{useSimulatorEngine.js,SimulatorActive.jsx,SimulatorDiagnostics.jsx}`,
`components/exam/ExamNavigator.jsx`, `pages/SittingReview.jsx`, backend `services/{assignedExams,sittingReview}.js`,
`vite.config.js`.

1. **Resume, and no silent wipe:**
   - An unfinished timed sitting of a set (in `ree_sim_cache`) shows **Resume · 34 min left** on its card.
   - Starting a timed set while another exam is unfinished first asks: Resume that one / Start anyway.
     Today `BoardSimulator.jsx:123` overwrites the draft without asking.
2. **Leave:** a running timed exam gets a Leave button ("The clock keeps running; resume from Assigned"), since its
   deadline is absolute.
3. **The set's title on screen:** `SimulatorActive` shows the set's title while it is taken, not "Mock board in
   progress".
4. **Results that fit a set** (`SimulatorDiagnostics` when `retake.kind === 'assigned'`):
   - A one-subject set gets a headline of % correct against a 70% pass mark: no weighted-average wording, no
     "Not asked" rows.
   - **By subtopic** breakdown. `RUN_SELECT` adds `subtopicId` and the subtopic name.
   - Actions: Review mistakes, Take again, Practise missed, Back to Assigned.
   - Mixed-subject sets keep today's PRC layout.
5. **Practice counts:**
   - `listForLearner` adds `mine.practised` = `{ answered, right }`: the set's distinct items the learner has answered
     in any mode, scored on each item's latest answer. One query on `QuestionAttempt`, filtered by `userId` (indexed).
   - Cards show "Practised 120 of 294 · 78% right".
   - A practice set counts as done once every item has been answered, so **Up next** moves on.
6. **Back to the review:**
   - `mine` adds the last sitting's id and date, and the card gets a **Review last try** link.
   - `SittingReview` shows the set's title: `sittingReview.js` sends it.
7. **Navigator for long sets:** `ExamNavigator` gets an "Unanswered / Marked only" toggle. It also helps mock boards.
8. **Small fixes:**
   - Subject chips read "Math, 12 sets" to screen readers.
   - The full title is reachable without hover.
   - Descriptions can be expanded.
   - Remove dead `LEARNER_SECTIONS` / `sectionOrder` (`examMath.js:97-115`).
   - Add `/api/assigned-exams` to the service worker's NetworkFirst runtime cache, so the list opens offline.

Not changing: each learner's own choice order (an earlier owner decision), and the confidence tap in Practice.

---

## Part D — Content (no code; packs handed over as files)

Every pack follows `docs/agents/cloud-module-session.md` and `docs/module-packs.md` exactly:
- transcribe faithfully and keep the official key;
- solve every item myself, re-computing calculation items in Python in the scratchpad;
- write each explanation in the app's layout: Key idea, numbered Solution, Answer;
- run `node ree-tracker-backend/scripts/check-module-pack.js` until it prints `OK: ready to import.`;
- hand over the file with the change list: key changes, wording fixes, repeats, unsure items, and items left out for
  figures.

**D0. Algebra explanations.** If the owner still has the earlier session's pack link, they import it. If not, I rebuild
it as an `updateExplanations` pack from the bank's own text (340 items).

**D1. Review the live sets:** Trigonometry, Analytic Geometry 1 and 2, Algebra, D2026F Quiz.
- Re-solve every item, the 50-item Tests first, then the practice sets.
- Output: a list of suspect keys (with question ids, for the owner to fix in the editor or in Proofread), plus an
  `updateExplanations` pack for explanations that are wrong or thin.

**D2. Coach G modules, as the owner attaches them.** One pack per module. What to attach for each: the **PROBS PDF**
(required), plus the **ANSWER KEY** and **SOLUTION** files when they exist. With no key, I solve every item and list
the unsure ones.

| Subject | Module to attach | Live topic(s) it fills |
|---|---|---|
| Math | Geometry & Complex | Plane Geometry, Solid Geometry, Complex Numbers |
| Math | Calculus 1 | Calculus 1 |
| Math | Calculus 2 (parts 1, 2) | Calculus 2 |
| Math | Differential Equations | Differential Equations |
| Math | Engineering Data Analysis | Probability & Statistics, Engineering Data Analytics |
| Math | Numerical Methods | Numerical Methods & Analysis |
| ESAS | Chemistry | Chemistry for Engineers |
| ESAS | Computers & PEC | Computer Programming, Electrical Standards & Practices |
| ESAS | Engineering Economy | Engineering Economics |
| ESAS | Fluid Mechanics | Fluid Mechanics |
| ESAS | Mechanics 1, 2 | Engineering Mechanics, Fundamentals of Deformable Bodies |
| EE | DC Circuits | Electric Circuits 1 |
| EE | AC Single Phase; AC 3-Phase | Electric Circuits 2 |
| EE | Electrostatics; Electromagnetics | Electromagnetism |
| EE | Transient & LC | Electrical Transient Analysis |
| EE | DC Machine; Transformer 1, 2 | Electrical Machinery 1 |
| EE | Induction Motor; Synchronous Machine | Electrical Machinery 2 |
| EE | Transmission Line | Power System Analysis |
| EE | Power Plant & Illumination | Power Plant Engineering, Electrical System & Illumination Design |

Sets for each module:
- **Test:** items 1–50, at the handout's time.
- **Practice Problems:** the rest, at 2 minutes an item, split when over 300 items.
- **Titles:** `<Module> - Test (<SUBJ>) CG2026A`.
- **Published:** yes.

**D3. Topic Check sets from the bank** for the 22 topics with no handout. The owner provides nothing for these.
- Math: Advanced Engineering Mathematics, Vector Analysis, Math in the Modern World.
- ESAS: Basic OSH, Basic Thermodynamics, EE Laws/Codes/Ethics, Environmental Science, Material Science, Microprocessor
  Systems, Physics for Engineers, Research Methods, Technopreneurship, Quantities (ESAS).
- EE: Distribution Systems, Electrical Apparatus, Electronics 1 and 2, Feedback Control, Electronic Communications,
  Industrial Electronics, Instrumentation & Control, Power System Protection, Quantities (EE).

Method for each topic:
- **Select:** read the topic's bank read-only (Supabase SQL). Pick 50 items spread across its syllabus subtopics, with a
  difficulty mix, skipping flagged and reported items.
- **Small banks:** topics with fewer than 70 items (Protection 26, Quantities 20/35) get every item that checks out.
- **Solve** each item again. A wrong or doubtful key leaves the set and goes on the list (question id, why) for the
  owner to fix.
- **Pack:** copy the bank's exact text, so the import reuses the question rather than copying it. Set
  `updateExplanations: true` with the explanation kept or rewritten. The server refuses any key that differs from the
  bank's, so every key is checked twice.
- **Delivery:** one pack per subject (a pack holds up to 12 sets), with per-question `topic`.
- **Set:** `<Topic> - Topic Check (<SUBJ>)`, kind `exam`, at the board's pace (`paceMinutes`, `examMath.js:11`).

**Agents:** topics are independent, so content runs as parallel subagents, at most 3 at a time. Each gets this recipe
and its topic. I review every pack: the checker must pass, I re-solve 10 items picked at random, and every change-list
entry gets my look.

---

## Wider improvement list (ranked; for later rounds, not built now)

1. **Figures in questions** (image upload on `Question`). Packs drop every figure item today; Coach G EE is full of them.
2. **Push when a scheduled exam opens or is unlocked** (pg_cron job).
3. **Classes or cohorts:** assign sets to a group, track who hasn't started.
4. **A per-set study loop:** after a Test, Today offers "Practise missed" and the matching lesson subtopic.
5. **Today nudges toward EE:** EE is 45% of the board but gets less practice than Math, which takes 55% of answers.
6. **A question history view** (`QuestionVersion` is written but never shown).
7. **A bank filter by source** ("all items from pack coach-g-cg2026a"), by type and by difficulty.
8. **Item statistics on the admin side:** discrimination index and time per item (`timeSpentMs` is stored).
9. **Splitting the largest files:** `useSimulatorEngine.js` (1,001 lines), `useStore.js`, `battleLifecycle.js`.
10. **A Playwright flow for assigned exams:** publish, take, results. None exists.

---

## Verification

- **Backend:** `cd ree-tracker-backend && DATABASE_URL=postgres://x@localhost/x npx vitest run`. New tests:
  - set creation inside the import transaction, and rollback when it fails;
  - one push per import;
  - checker/server parity on the cases in B4;
  - `PUT` saves `type`;
  - `listForLearner` returns `practised` and the last sitting;
  - `sittingReview` sends the title.
- **Frontend:** `npm run test --workspace=ree-tracker`, `npm run lint:ratchet`, `npm run build`, `npm run check:bundle`
  (boot is at about 96.5% of budget, so new screens load lazily) and `npm run check:sw`. New and updated tests:
  - `PackImport` preview and grouped problems;
  - the Proofread view;
  - `editSlots` with 6 choices;
  - `AssignedExamsTab` Resume / Review last try / practised;
  - `SimulatorDiagnostics` results for an assigned set;
  - the `ExamNavigator` filter.
- **Look:** a 375 px and desktop check of each changed screen with Playwright (the run skill) against Vite with a
  stubbed fetch (the proof-page pattern in NEXT_STEPS 0i), with screenshots sent to the owner.
- **Content:** every pack prints `OK: ready to import.`; every calculation item is re-computed in Python; the owner runs
  the dry run (Import pack preview) before importing.
- **Bookkeeping:** `FEATURES.md` (required by CLAUDE.md), `docs/NEXT_STEPS.md` and the done/waiting table in
  `docs/module-packs.md` are updated in the same commits.
- **Owner after deploy** (production writes stay the owner's):
  - import a pack;
  - open Proofread;
  - take a set on a phone: Resume, Leave, results, Review last try.

## Order of work

1. Part A, then Part B, then open PR 1. B2 and B3 should be live before many packs are imported.
2. While PR 1 is in review: D1 (review the live sets) and D3 (Topic Check packs). D2 runs whenever the owner attaches a
   module.
3. Part C, then PR 2.
