# PR 2: Assigned exams layout — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every assigned set's row scannable in two lines (name + status, then small facts), with the whole row
as the tap target, on Exams › Assigned and Admin › Assigned exams.

**Architecture:** One pure module (`rowFacts.js`) decides a row's status pill and its fact chips; `SetRow` (learner)
and `AdminSetRow` (admin) draw them. Most of spec Part B already shipped in earlier rounds (cards with "n of m done"
and a progress bar, Up next, the Continue strip, the admin status filter and draft counts, the label from PR 1), so
this plan covers only what is left.

**Tech Stack:** React 18 + Vite PWA, Vitest + Testing Library, Tailwind.

**Spec:** `docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md`, Part B.

## Global Constraints

- **Branch:** commit only on `claude/admiring-ride-u25u72`; one PR into `main`.
- **Commit trailer**, on every commit:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01L1Yfnp15nvmWbEeYgRdBVR`.
- **No model identifiers** in code, comments, commits or the PR.
- **`FEATURES.md`** changes in the same commit as the behaviour it describes (CLAUDE.md rule), and no sentence in it
  may contradict the new behaviour.
- **No data or API changes.** Frontend only.
- **Boot bundle stays under 700 kB** (`npm run check:bundle`; 682,553 B now). Everything here is in the lazy
  assigned-exams chunks.
- **No user-facing feature is removed.** Every line a row shows today (practised, class average, Review last try,
  Unfinished, Covers, description, closing time) stays reachable on the row.
- **Copy:** plain words, sentence case, no exclamation marks.
- **Accessibility:** tap targets at least 44 px tall; one interactive control per action (no nested buttons); a row's
  accessible name stays its label ("Algebra · Test").

## Review Focus

- **A row with two actions** (Start plus Review last try): tapping the row starts; the link still works on its own.
  Pinned in Task 1 (`Review last try still opens the review`).
- **A shut set** (locked, closed, not open yet) has no action, so the row must not look or act tappable. Pinned in
  Task 1 (`a locked set's row has no start control`).
- **Status precedence** when several apply (taken and closed; next and locked): at most two pills, by a fixed order. Pinned in
  Task 1's `rowPills` tests.
- **Long names on a phone** wrap to two lines beside the pill without pushing it off-screen. Checked in Task 3's
  375 px screenshots.
- **Admin rows keep every action** (Proofread, Results, Edit, Publish, More). Pinned in Task 2.

---

## File map

| File | Change | Task |
|---|---|---|
| `ree-tracker/src/features/assigned-exams/rowFacts.js` + test | new: `rowPills`, `rowChips` | 1 |
| `SetRow.jsx`, `AssignedExamsTab.jsx` (+ test) | two-line row, whole-row tap, Continue label, best try on the sheet | 1 |
| `admin/AdminSetRow.jsx` (+ `AssignedExamsAdmin.test.jsx`) | chips line, takers on the right | 2 |
| `FEATURES.md` | Assigned entries | 1, 2 |

---

### Task 1: Learner rows read in two lines, and the whole row starts the set

**Files:**
- Create: `ree-tracker/src/features/assigned-exams/rowFacts.js`, `rowFacts.test.js`
- Modify: `SetRow.jsx`, `AssignedExamsTab.jsx` (LearnerCard passes `place`; Continue strip; StartSheet)
- Test: `AssignedExamsTab.test.jsx`

**Interfaces:**
- Produces:
  - `rowPills(exam, { resuming, next, fresh }) → Array<{ tone, label }>` (at most two, in this order; the same
    wording the row shows today, so existing tests keep passing):
    1. the progress pill, first match wins:
       - `exam.mine` → `{ tone: best >= PASS ? 'success' : 'amber', label: triesLine(exam.mine) }` ("Best 78% · 2 tries");
       - `resuming` → `{ tone: 'velocity', label: 'In progress' }`;
       - otherwise, only for an open set: `next` → "Up next", else `fresh` → "New" (tone `velocity`);
    2. the shut pill when availability is `locked` ("Locked", amber), `upcoming` ("Not open yet", velocity) or `closed`
       ("Closed", neutral).
  - `rowChips(exam, { place, practice }) → string[]`: `[place, '<n> items', time]` where `place` is what the card
    doesn't already say (the section in a topic card, the topic in a section card; omitted when null) and `time` is
    `examLength(timeLimitSecs)` + `' timed'`, or `'untimed'` when `practice`. Example:
    `['Test or Evaluation', '50 items', '1 h 30 min timed']`.
  - `SetRow` gains a `place: string | null` prop (LearnerCard passes the group's other axis: `g.name` is the card's
    group, so pass the section name in a topic card and the topic name in a section card; `ctx` has `sectionOf` and
    `topicOf`).

- [ ] **Step 1: Write the failing tests**
  - `rowFacts.test.js`: `rowPills` for mine (pass and below pass), resuming, next, fresh, next+fresh (Up next wins),
    locked/upcoming/closed alone, closed with mine (both pills, score first), locked with next (Locked only); `rowChips`
    with and without `place`, timed and practice.
  - `AssignedExamsTab.test.jsx`:
    - `a row reads name and status on one line, facts on the next`: a set "Algebra - Test (MATH) CG2026A" in a topic
      card shows "Algebra · Test", a "Test or Evaluation" chip, "50 items" and "1 h 30 min timed".
    - `the whole row starts the set`: clicking the row's name text opens "Before you start" for it.
    - `Review last try still opens the review`: with `mine.lastSessionId`, clicking the link navigates to the review,
      not the start sheet.
    - `a locked set's row has no start control`: no button named `Start: …` for it, and the pill reads "Locked".
    - `a row's pills sit on the name's line`: the pills are in the same flex line as the heading (the heading's parent
      contains the pill).
    - `Continue names the set by its label`: with an unfinished timed sitting, the strip reads "Algebra · Test".
    - `the start sheet shows your best try`: a set with `mine: { best: 78, attempts: 2 }` shows "Your best: 78% · 2
      tries".
  - Existing tests keep passing unchanged except those asserting the old "N items · X timed, or untimed practice"
    line; say which in the report.
- [ ] **Step 2: Run to see them fail.** `cd ree-tracker && npx vitest run src/features/assigned-exams` — the new
  tests FAIL.
- [ ] **Step 3: Implement**
  - `SetRow` layout:
    - The `article` is `relative` with `min-h-11`. Line 1: `SetTitle` (flex-1, the name wraps) and, at the right,
      the `rowPills` (`shrink-0`, stacked or wrapped, never pushing past the edge).
    - Line 2: `rowChips` as small neutral `Badge`s, wrapping.
    - Below, the existing secondary lines, unchanged in wording: Covers, description (`line-clamp-2`), practised,
      class, Unfinished, Review last try, and the closing time for an open set (`availabilityLine` only when
      unchanged: `availabilityLine`).
    - The action button stays (Start / Take again / Resume, same labels and `aria-label`s). It carries the
      stretched-target class `after:absolute after:inset-0 after:content-['']` so tapping anywhere on the row
      triggers it; the Review last try link gets `relative z-10`. Shut rows have no button and no stretched target.
  - `AssignedExamsTab`:
    - The Continue strip shows `labelText(setLabel(unfinished.title))` (its `aria-label` keeps the full title).
    - `StartSheet` adds a list item "Your best: {best}% · {n} tries" (singular "try") when `exam.mine`.
  - `FEATURES.md`, learner Assigned entry: "Each set reads in two lines: its name with its status beside it (New,
    Up next, In progress, Best 78% · 2 tries, Not open yet, Locked, Closed), then its section or topic, items and time; tap anywhere on the row to start.
    Before you start shows your best try."
- [ ] **Step 4: Run.** `cd ree-tracker && npx vitest run src/features/assigned-exams src/pages` — PASS; then the full
  frontend suite and `npm run lint:ratchet` once.
- [ ] **Step 5: Commit** "Assigned exams: rows read in two lines, and the whole row starts the set".

---

### Task 2: Admin rows match

**Files:**
- Modify: `admin/AdminSetRow.jsx`
- Test: `admin/AssignedExamsAdmin.test.jsx`

**Interfaces:**
- Consumes: `rowChips` (Task 1).

- [ ] **Step 1: Write the failing tests** in `AssignedExamsAdmin.test.jsx`:
  - `admin rows show the facts as chips`: a published 50-item, 90-minute set in a topic card shows chips
    "Test or Evaluation", "50 items", "1 h 30 min timed".
  - `takers sit beside the actions`: the takers line and the Proofread button share one container (the right column).
  - Existing action tests (Proofread, Results, Edit, Publish, More) still pass unchanged.
- [ ] **Step 2: Run to see them fail.**
- [ ] **Step 3: Implement**
  - Line 1: the status pills as today (Published/Draft, No section, Locked, Scheduled, Closed) then `SetTitle`.
  - Line 2: `rowChips(exam, { place, practice: section.mode === 'practice' })` as neutral `Badge`s, plus the subject
    chip for Mixed sets, then "posted {day}" / "saved {day}" as muted text.
  - Takers: "{n} took it · average {avg}%" moves into the right-hand column above the buttons on `sm` and up, and
    stays under the facts on phones.
  - `AssignedExamsAdmin` passes `place` the same way LearnerCard does.
  - Covers, Opens/Closes lines and the More panel unchanged.
  - `FEATURES.md`, admin Assigned entry: rows read like the learner's (name, then section or topic, items, time as
    chips), with takers and the average beside the actions.
- [ ] **Step 4: Run** `cd ree-tracker && npx vitest run src/features/assigned-exams` — PASS; full suite and lint once.
- [ ] **Step 5: Commit** "Admin › Assigned exams: rows match the learner's, takers beside the actions".

---

### Task 3: Verify, look, open the PR

- [ ] **Step 1:** Frontend suite, `lint:ratchet`, `VITE_BACKEND_URL=http://localhost:5000 npm run build`,
  `check:bundle`, `check:sw`; backend suite (unchanged, run once).
- [ ] **Step 2: Look check.** Playwright at 375 px and 1280 px against a local, git-excluded proof page with stubbed
  replies: learner By topic and By section, the start sheet, admin By topic. Expect no horizontal overflow, names
  wrapping at most two lines, pills on the first line.
- [ ] **Step 3:** Push, open the PR (What / Why / How / Checks / After deploy, footer lines), send the screenshots,
  ask whether to watch it.
