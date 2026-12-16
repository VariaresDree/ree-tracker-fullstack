# App review, December 2026

Date: 2026-12-16. Usage numbers are aggregate counts from read-only queries run on 2026-12-16. No personal data,
question text or handout text is in this file.

**Scope:** what the app does and who uses it, where features overlap, what to improve next (ranked), and how long the
free tiers last. **Recommendations only.** No user-facing feature is removed in this round (owner's answer, 2026-12-16).
Only two invisible pieces of dead code went in PR 1: the unused `useFlag` selector and `SetRow`'s unused `tag` prop.

## Summary

- The app is used daily by a small group: 36 accounts, 23 active in the last 14 days, 24 with at least one answer.
- Practice, flashcards and study sessions carry the load. Battles, mock boards and assigned exams are used by roughly
  half the group. The planner, focus blocks, printed sets, scanning and notes are used by a handful or by nobody.
- The free tiers are fine for this group. The database is at 189 of 500 MB, and one table (`QuestionVersion`) is 45% of it.
- The next rounds worth doing, in order: figures in questions, a push when a scheduled exam opens, classes, and a
  per-set study loop. The full list is under "Ranked improvements".

## Inventory

Usage as of 2026-12-16. "Users" means distinct learners who ever created a row.

### Core learning

| Feature | Rows | Users | Latest | Read |
|---|---|---|---|---|
| Practice sessions (`ExamSession` ACTIVE_REVIEW) | 737 | 20 | 15 Dec | Core. |
| Answers (`QuestionAttempt`) | 14,205 | 24 | 15 Dec | Core. Feeds θ, readiness, rankings. |
| Study sessions | 632 | 19 | 15 Dec | Core. |
| Flashcards (`SRSCard` scheduled) | 4,902 | 24 | 11 Dec | Core. Every active learner has cards. |
| Flashcard reviews (`CardReview`) | 3 | 2 | 12 Dec | Almost unused. |
| Bookmarks | 12 | 4 | 9 Dec | Light. |
| Question reports (`QuestionFlag`) | 95 | 11 | 5 Dec | Healthy. A real quality feedback loop. |

### Exams and competition

| Feature | Rows | Users | Latest | Read |
|---|---|---|---|---|
| All timed or tagged sittings (`ExamSession`) | 874 | 25 | 15 Dec | Total across the kinds below. |
| Assigned exams (sittings tagged with a set) | 17 | 15 | 7 Dec | 132 sets, 17 timed tries. Wide catalogue, shallow use so far. |
| Battles (sittings) | 97 | 16 | 6 Dec | Used. 22 rooms. Quiet since 6 Dec. |
| Mock boards (`BOARD_SIM`) | 32 | 11 | 7 Dec | Used. |
| Diagnostic | 7 | 7 | 24 Nov | One-off by design. |
| Gauntlet | 1 | 1 | 10 Sep | Effectively unused. |

### Planning, tracking and tools

| Feature | Rows | Users | Latest | Read |
|---|---|---|---|---|
| Planner tasks | 162 | 3 | 11 Dec | Heavy for 3 people, absent for the rest. |
| Focus blocks | 10 | 3 | 14 Nov | Light. |
| Readiness snapshots | 286 | 33 | 16 Dec | Automatic. Everyone gets one. |
| Forecast snapshots | 193 | 30 | 16 Dec | Automatic. |
| Printed sets | 5 | 3 | 9 Nov | Light. |
| Scanned sheets | 2 | 1 | 30 Oct | Almost unused. |
| Mistake tags | 2 | 2 | 22 Nov | Almost unused. |
| Outside scores | 1 | 1 | 30 Oct | Almost unused. |
| Notes (`UserNote`) | 0 | 0 | none | Unused. |
| Practice sets (`PracticeSet`) | 0 | none | none | Unused. |

### Content

| Store | Rows | Latest | Note |
|---|---|---|---|
| Questions in the bank | 29,491 | n/a | Edit history is the largest table (see headroom). |
| Assigned sets | 132 | n/a | Packs keep arriving (weekly exams next). |
| `Material` (handouts) | 173 | 5 Dec | One of three handout stores. |
| `QuizFile` | 38 | 10 Nov | One of three handout stores. |
| `ReferenceCard` | 2,323 | 19 Nov | One of three handout stores. |

### What the numbers say

- **Keep and invest:** Practice, flashcards, assigned exams, question reports, rankings.
- **Keep as is:** Battles, mock boards, diagnostic, readiness and forecast.
- **Quiet but harmless:** planner, focus, printed sets, scanned sheets, mistake tags, outside scores, notes.
  They cost little to keep. Judge them again when the group grows.
- **Gauntlet** has one run in its life. It is the first candidate if the owner ever wants to simplify (not now).

## Overlaps

Listed so the owner can decide later. Nothing is merged or removed in this round.

### Six ways to sit a timed exam

| Route | Used for | Sittings |
|---|---|---|
| Assigned exam | Coach G sets, preboards, weekly exams | 17 |
| Mock board (`BOARD_SIM`) | Full board simulation from the bank | 32 |
| Battle | Head to head | 97 |
| Diagnostic | First-time baseline | 7 |
| Gauntlet | Long mixed run | 1 |
| Practice (`ACTIVE_REVIEW`) | Untimed or timed study | 737 |

- They share the simulator engine (`useSimulatorEngine.js`, about 1,000 lines) but start, save and review differently.
- **Risk:** every new exam rule (for example "first try counts") has to be checked in each route.
- **Suggestion:** keep the routes, but give them one shared sitting summary so results, history and rankings read from
  one place. Gauntlet is the cheapest to fold into Mock board if it is ever simplified.

### Several predictors

- Readiness, the forecast, θ on the user (drives Practice), the leaderboard θ, and the new ranking score (Part C of
  the spec) all estimate "how ready are you".
- They answer slightly different questions and use different windows, so two screens can disagree.
- **Suggestion:** after Part C ships, write one page that says which number is shown where and why. Do not add a fifth.

### Three handout stores

- `Material` (173), `QuizFile` (38) and `ReferenceCard` (2,323) all hold handout-style content with separate upload and
  display paths.
- **Suggestion:** no code change now. When the next handout feature is built, route it through one store and migrate
  the others behind it. Handout text stays out of the public repo either way.

## Ranked improvements

Ranked by learner value for the effort, with the free-tier cost in mind. Items 1 to 10 carry over the owner's earlier
list. Items 11 to 14 come from the rankings-and-assigned spec (`docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md`).

| # | Improvement | Why | Cost and free-tier note |
|---|---|---|---|
| 1 | **Figures in questions** (image upload) | Many board items need a diagram. Without figures, those items are text-only or left out. | Needs image storage. Compress on upload and watch the database or bucket size (see headroom). Largest item. |
| 2 | **Push when a scheduled exam opens** | Weekly exams will open on set days. Learners should not have to check. | Reuses the existing push and scheduler. Small. Pairs with the "NEW at opens time" rule from PR 1. |
| 3 | **Classes or cohorts** | Rankings, assigned sets and weekly exams will want groups once more than one review group joins. | Schema change. Medium. Do it before the Rankings page hardens around one global list. |
| 4 | **Per-set study loop after a Test** | After a Test, send the learner to the items they missed, then back to the topic. | Uses existing practice and mistake data. Medium. |
| 5 | **Today nudges toward EE** | EE carries 45% of the board and is where the Overall score is most sensitive. | Small. A rule in Today's suggestions. |
| 6 | **Question history view** (`QuestionVersion`) | Admins can see and restore edits. Pairs with the trim plan below. | Small to medium. Read only at first. |
| 7 | **Bank filter by source, type and difficulty** | Easier to build custom sets and to check coverage. | Small. Index the columns it filters on. |
| 8 | **Admin item statistics** (discrimination, time per item) | Shows which items are weak or slow, from answers already stored. | Medium. Feeds the 3-parameter model later. |
| 9 | **Split the largest files** (`useSimulatorEngine.js` about 1,000 lines, `useStore.js` about 900, `battleLifecycle.js` about 970) | Lower risk per change, faster review. | No user change. Do it file by file, behind the existing tests. |
| 10 | **A Playwright flow for assigned exams** | Assigned exams are the newest, fastest-changing area. One end to end flow guards open, start, submit, review. | Small. Runs in the existing e2e job. |
| 11 | **Rankings page and the fairer Overall score** (spec Part C). **Done: #428.** | Fixes the "short lucky run tops the list" and "Math-only learner ranks first" problems. | PR 3. Incremental rebuild keeps it small at today's size. |
| 12 | **Online status with an opt-out** (spec Part C). **Done: #428.** | Makes the group feel present. | A heartbeat only while the app is visible, so Render stays within its hours. |
| 13 | **Assigned layout** (spec Part B). **Done: #427.** | Clear names, progress per topic, a Continue strip. | PR 2. No data change. |
| 14 | **Weekly exam packs** (spec Part D). Math 1 and 2 live; ESAS and EE in the owner's content session. | Content, not code. Math 1 and 2 are attached. ESAS and EE follow. | No code. Uses the pack recipe. |

Notes on order:

- 13 and 11 are already planned as PR 2 and PR 3, so they come before the list above.
- 2 depends on nothing and is the cheapest visible win after PR 3.
- 3 should be settled before 11 is final, because a per-class ranking changes what the list shows. If the owner wants
  it first, build 3 before PR 3.
- 6 is worth doing together with the database trim (see headroom), since both touch `QuestionVersion`.

## Free-tier headroom

### Database (Supabase free, 500 MB)

- **Now:** 189 MB used, 311 MB free.
- **Largest tables:** `QuestionVersion` 85 MB, `Question` 45 MB, `QuestionAttempt` 12 MB,
  `QuestionPendingReview` 11 MB, `ReferenceCardVersion` 3.4 MB, `ReferenceCard` 2.7 MB.
- **`QuestionVersion` is 45% of the database.** It holds edit history snapshots, and every pack key fix and wording fix
  adds one.
- **What grows with learners:** `QuestionAttempt` at 14,205 rows is 12 MB, about 0.85 KB a row. 100 learners at 5,000
  answers each would be about 500,000 rows, roughly 420 MB. That alone would fill the tier. The ranking work, the
  attempts index and the incremental score rebuild exist so that cost stays flat as rows grow, but the rows themselves
  still need room.
- **At about 400 MB (80%):**
  1. Trim `QuestionVersion`: keep the latest few versions per question and the ones tagged as key fixes; drop the rest.
     This alone frees most of its 85 MB.
  2. Archive or summarise old `QuestionAttempt` rows beyond the ranking window (180 days), keeping per-learner totals.
  3. Check `QuestionPendingReview` for rows already decided.
- **Before the limit:** the free tier stops accepting writes past its limit. Do not wait for that. Check size monthly
  (Supabase dashboard, Database, Usage).
- **If figures in questions ship (item 1):** store images in a bucket, not in the database, and compress on upload.

### Render (free web service)

- **Limit:** 750 free instance hours a month, one instance, sleeps after 15 idle minutes, which means a cold start for
  the first request after a pause. One always-on instance for a full month uses about 744 hours, so the tier covers
  one service running all month but not two.
- **Current use:** not in the usage queries, so no figure here. Read it from the Render dashboard (Billing or Usage)
  and add it to this doc.
- **What keeps it awake:** the keepalive job, plus the scheduled reminders. The online-status heartbeat (spec Part C)
  only runs while someone has the app open.
- **What to watch:** the hours used so far this month against 750, and cold-start complaints.
- **Near the limit:** drop the keepalive ping to what reminders need, and stop any new always-on work. Do not add a
  second service.

### Vercel (Hobby)

- **Limits to watch:** monthly bandwidth, build minutes and serverless or edge request counts on the Hobby plan.
  Current use is not in the usage queries, so no figure here. Read it from the Vercel dashboard (Usage).
- **Boot bundle:** about 682 of 700 kB (`npm run check:bundle`). That budget is the real constraint on the frontend
  before bandwidth is. New pages load lazily.
- **Near the limit:** raise cache lifetimes on static assets, drop unused images, and keep the service worker cache
  doing its job.

### Summary

| Resource | Used | Limit | Act at | First action |
|---|---|---|---|---|
| Database | 189 MB | 500 MB | about 400 MB | Trim `QuestionVersion` |
| Render hours | read from dashboard | 750 h a month | about 650 h | Reduce keepalive pings |
| Vercel | read from dashboard | Hobby plan quotas | about 80% of any quota | Cache more, ship less |
| Boot bundle | about 682 kB | 700 kB | now | Lazy-load new code |

## Listed, not changed

- **Duplicated reminder and keepalive scheduling.** The same jobs are scheduled twice: Supabase `pg_cron`
  (`docs/ops/scheduled-jobs.sql`) and GitHub Actions (`.github/workflows/reminders.yml`, `keepalive.yml`).
  - The pg_cron job is the on-time one. The GitHub workflow was found running about every 8 hours instead of its
    schedule, and stays as a backup.
  - The backend already guards against double sends (a learner's reminder is claimed once a day).
  - **Decision for the owner:** which one stays. Until then both run, and nothing changes.
- **The three handout stores, the six exam routes and the predictors** (see Overlaps). Recommendations only.

## What changed in code with this review

- Removed `useFlag` from `ree-tracker/src/store/slices.js` (no callers found).
- Removed the unused `tag` prop and its badge from `SetRow`.
- Nothing else. Behaviour is unchanged.
