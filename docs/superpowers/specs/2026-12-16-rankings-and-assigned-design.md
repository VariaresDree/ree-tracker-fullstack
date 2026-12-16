# Rankings page, Assigned exams fixes and layout, weekly exams — design

Date: 2026-12-16. Status: waiting for the owner's approval.

## Why

The owner reviews for the REE board with a small group (36 accounts, 23 active in the last 14 days). They reported:

1. **Rankings repeat.** The list shows the top 20, then the same 20 again as it grows.
2. **The Assigned tab says "131 NEW" for good.** The badge never clears after the sets are seen.
3. **Set names are hard to tell apart.** Rows like "Test CG2026A" don't say which topic they belong to. Some screens
   lose the title altogether.
4. **The Assigned layout** (Admin › Assigned exams and Exams › Assigned) needs a cleaner design built around clear names.
5. **Rankings should be their own page.** It should show who is online, how each learner compares with the others,
   and a fairer way of ranking. It needs a clear hierarchy, rows you can scan, and a clear view of your own standing.
6. **Weekly exams are coming.** Math Weekly Exams 1 and 2 are attached now, and more will follow for every subject.
7. **App review.** The owner asked for a review of the whole app: what to improve, what can grow, and how it stays
   free. They chose to remove nothing that users see.

The owner's answers (2026-12-16):

- **Ranking:** separate tabs for exam scores and for ability.
- **Online status:** shown, with an opt-out for each user.
- **Removals:** none.
- **Weekly exam time:** the board's time for each subject (Math 5 h, ESAS 4 h, EE 6 h).
- **Exam ranking list:** a learner sees it only after their own first timed try (or once the set closes). Past tries
  are included by name.
- **A deleted first try:** the next try becomes the first, as decided on 2026-11-26.

## Goals

- **Bugs:** each of the three bugs is fixed, with a test that fails before the fix.
- **Names:** every assigned set reads as "what it is" at a glance on every screen, such as "Algebra · Test", with its
  series (CG2026A) as a chip.
- **Rankings page:** its own page, with three tabs (Exams, Overall, This week), a "Your standing" card, online dots
  and an opt-out.
- **Fairer ranking:** a learner can't top the Overall list with a handful of answers or by repeating questions they
  have already seen.
- **Weekly exams:** they import with the existing pack recipe and sit in the existing "Weekly Exam" section.
- **Free:** everything stays on the free tiers (Vercel Hobby, Render free, Supabase free).

## Non-goals

- New exam types, classes or cohorts, figures in questions. These are in the app review as later rounds.
- Changing how Practice picks questions, or the per-learner θ that drives it. The new ranking score is separate and
  used only for rankings.
- Real-time chat or social features.

## Anti-goals

- **No user-facing feature is removed** (owner's answer). Only invisible dead code may go.
- **No paid service** and no new always-on process.
- **No new boot weight:** the Rankings page loads lazily. The boot bundle is at about 675 of 700 kB.
- **No public "last seen at 3:42 pm" timestamps.** Presence shows only "online now" or "active today", and only for
  people who haven't hidden it.

## Constraints

- **Stack:** React + Vite PWA on Vercel; Express + Prisma on Render free (sleeps after 15 idle minutes, single
  instance); Supabase Postgres (189 MB used of 500 MB).
- **CI must stay green:**
  - guards, `lint:ratchet` (0 errors), vitest, build, `check:bundle`, `check:sw`;
  - backend vitest, backend-db (`prisma migrate diff`), e2e-authed, Lighthouse.
- **Process:**
  - UI work goes in pull requests from `claude/admiring-ride-u25u72`, using the repo PR template.
  - `FEATURES.md` is updated in the same commits (CLAUDE.md).
- **Content stays out of the repo:** the repo is public, so packs and handout content are never committed.
- **Live data today** (read-only, 2026-12-16):
  - **LeaderboardEntry:** 20 rows. Every row has `se = 0.35` (the floor).
  - **Ranks 1 and 2:** #1 has 70 answers; #2 has 5,055.
  - **Calibration:** no question is calibrated yet (`calibrationN ≥ 30`: 0), so item difficulty comes from the 1/2/3
    rating.
  - **Size:** 132 assigned sets, 14,205 attempts.

## What's wrong today (found in the code)

- **Rankings repeat** (`ree-tracker/src/features/exams/RankingsTab.jsx`):
  - **The client ignores the cursor.** It decides there is more when a page has exactly 20 rows
    (`setHasMore(agents.length === PAGE)`) and ignores `nextCursor`. With exactly 20 ranked users the cursor is null,
    so the next request returns page 1 again, and it is appended.
  - **The server fallback ignores the cursor too.** `liveFallbackPaginated` (`leaderboardRoutes.js:345-375`) ignores
    the cursor, always returns `nextCursor: String(limit)`, and prepends the learner's own row to every page.
  - **The first page has 21 rows** for a learner outside the top 20, so the "exactly 20" test ends the list early.
  - **The cursor is a rank number,** so a rebuild between pages (every 45 s) can repeat or skip rows.
  - **Rows are numbered by position in the array, and React keys repeat.**
- **The NEW badge never clears:**
  - **What counts as new:** "New" means "open and not taken timed" (`examMath.js:79`), and nothing records that a
    learner has seen a set.
  - **Practice sets never leave the count.** Practice never tags a sitting, so finishing a practice set never clears
    it, although `isDone` already counts it as done.
- **Titles:**
  - **Rows drop the handout name.** `shortTitle` strips "Algebra - " inside a topic card, which leaves "Test CG2026A".
    In By section view, many identical "Test CG2026A" rows sit together.
  - **Sitting review** (`pages/SittingReview.jsx`) says "Assigned exam review" with no title.
  - **The start sheet's heading** is "Before you start". The title is only a tiny eyebrow.
  - **Truncation on phones:** Past sittings (`DataTable`), Today's new-exam link and the Battle lobby cut the title.
- **Ranking quality:**
  - **Low bars to entry and to the top.** θ is a running update over every graded answer, repeats included. The entry
    bar is 20 answers, and a short lucky run can top the list.
  - **No real measure of certainty.** SE is floored, so it says nothing about how sure the estimate is.
  - **Board weights ignored.** Nothing reflects the board's weights (Math 25 / ESAS 30 / EE 45), so a Math-only
    learner can rank first.

## Approaches

### 1. Where Rankings lives

- **A. Its own page, `/rankings` (picked).**
  - **Phone:** a trophy button in the phone header. The bottom bar keeps its five tabs; Material and Apple both cap a
    bottom bar at five.
  - **Tablet and desktop:** a "Rankings" item in the sidebar.
  - **Other ways in:** links from Today's and Exams' rank cards. `/exams?tab=rankings` redirects.
- **B. A sixth bottom-bar tab.** One tap everywhere, but six items squeeze the labels at 320–375 px and break the
  platform norm.
- **C. Keep it as an Exams tab.** No new page, but the owner asked for it away from the exam page.

### 2. How the Overall list ranks people

- **A. Keep today's θ** and raise the entry bar. This is cheap, but repeats and the floored SE still skew it.
- **B. A separate ranking score (picked).**
  - **First tries only:** each learner's first graded answer to each question, weighted toward the last 60 days.
  - **Proper estimate:** fitted with the same 3-parameter model the app already uses, with a real SE.
  - **Board-weighted:** one score per subject, combined with the board's weights.
  - **Order:** by a cautious score (estimate minus one SE), so a small sample can't out-rank a large one.
  - **Entry bar:** a minimum number of questions per subject; anyone short of it is listed as provisional.
- **C. Points (XP or Elo).** Easy to grasp, but it rewards volume rather than readiness. The This week tab already
  covers effort.

### 3. Online status

- **A. Stamp `lastSeenAt` from requests (picked).**
  - **Where:** in the auth middleware, at most once a minute per user.
  - **Heartbeat:** a light ping every 60 s while the app is visible.
  - **Who counts as online:** seen within 2 minutes.
- **B. Socket presence** (the battle sockets). It is lost on every Render restart, and it keeps sockets open for
  everyone.
- **C. Supabase Realtime presence.** It adds a client SDK and a second sign-in path.

### 4. Clearing NEW

- **A. One "seen" time per learner (picked).** Opening the Assigned tab stamps it; NEW counts sets published after it
  that the learner hasn't done.
- **B. A seen row per learner per set.** It is exact, but adds a table that grows with sets × learners, for no visible
  gain.
- **C. Local storage only.** It doesn't follow the learner to another device.

### 5. Set names

- **A. Work the label out from the title at display time (picked).**
  - **Why it works:** all 132 live titles follow a few patterns, and packs keep making the same ones.
  - **Fallback:** a title that matches no pattern shows as written.
- **B. A stored `label` column.** It needs a backfill and an admin field, and it can drift from the title.

## The design

### Part A — bug fixes (PR 1)

#### A1. Rankings pagination

- **Client:**
  - Trust `nextCursor`; there is more only when it is non-null.
  - Merge pages by `uid`, never append duplicates.
  - Show each row's `rank` from the server, not its position in the array.
  - Key rows by `uid`.
- **Server, `/api/leaderboard/paginated`:**
  - **Snapshot-bound cursor.** The cursor carries the snapshot time and the last rank: `"<snapshotAt ms>:<rank>"`.
  - **Snapshot changed between pages:** the reply is `{ stale: true }`. The client keeps what it has and shows
    "Rankings updated · Refresh".
  - **The learner's own row** comes back once, as `me` beside the page, never inside `agents`.
  - **`liveFallbackPaginated`** honours the cursor and the same `me` rule, and returns `nextCursor: null` at the end.
- **Tests:**
  - client: exactly 20 users, 21 users, a stale snapshot, a duplicate `uid` in a page;
  - server: cursor paging through the snapshot and the fallback, `me` never inside `agents`.
- **Scope note:** this fix lands on today's Exams › Rankings tab first. Part C then moves the list to the new page and
  keeps the same paging code.

#### A2. NEW badge

- **Data:** a new column `User.assignedSeenAt DateTime?`. The migration sets it to the migration time for existing
  users, so the 131 old sets stop being "new" at once.
- **Default for later users:** an empty value is treated as the user's `createdAt`. A newcomer sees as new only the
  sets published after they joined, not 132 of them.
- **Endpoint:**
  - `POST /api/assigned-exams/seen` stamps `now()` and returns the previous value.
  - The client calls it when Exams › Assigned opens, and updates the cached badge to 0 at once.
- **Rule (shared, `examMath.js`):** a set counts as NEW when all three hold:
  - it is open;
  - it became available after the seen time. Available means the later of `publishedAt` and `opensAt`, so a
    weekly exam published early and opening on Saturday turns NEW on Saturday (my call);
  - it is not done, where done means taken timed **or** every item practised (today's `isDone`).
- **Today's new-exam link** uses the same rule.
- **Per-row "New" pill:** marks sets published after the **previous** seen time, so on the visit that clears the
  badge the learner can still see which rows are new. It goes on the next visit.
- **Backend `listForLearner`** returns `publishedAt` and the learner's `assignedSeenAt`, so the client needs no
  second call.
- **Tests:**
  - the badge clears after a visit;
  - a set published later shows as NEW again;
  - finishing a practice set clears it;
  - a newcomer's default.

#### A3. Set names everywhere

- **New pure helper `setLabel(title)`** in `features/assigned-exams/setLabel.js` returns
  `{ name, part, series, subject }`:

  | Title | name | part | series |
  |---|---|---|---|
  | `Algebra - Test (MATH) CG2026A` | Algebra | Test | CG2026A |
  | `Calculus 2 - Practice Problems 1 (MATH) CG2026A` | Calculus 2 | Practice Problems 1 | CG2026A |
  | `Algebra - Topic Check (MATH)` | Algebra | Topic Check | — |
  | `EE Preboard 1 (EE) CG2026A` | EE Preboard 1 | — | CG2026A |
  | `Math Weekly Exam 1 (MATH) CG2026A` | Math Weekly Exam 1 | — | CG2026A |
  | `Quantities/units/constants (EE) - Topic Check (EE)` | Quantities/units/constants (EE) | Topic Check | — |
  | `D2026F Quiz No.1` | D2026F Quiz No.1 | — | — |
  | `P2026L Math 01 Evaluation Exam` | P2026L Math 01 Evaluation Exam | — | — |

  - **Display text:** "name · part" (e.g. "Algebra · Test"), or the name alone, with the series as a small chip.
  - **Subject tags** like "(MATH)" are dropped only at the end of a segment. The "(EE)" inside a topic name stays.
  - **A test** runs every one of the 132 live titles (captured as a fixture) and checks that none comes out empty.
- **Replaces `shortTitle`:** rows lead with the full "name · part" in every view, so "Test CG2026A" never appears on
  its own.
- **Screens fixed:**
  - **Sitting review:** shows the label and series as its heading. `sittingReview.js` already sends the title.
  - **Start sheet:** the label is the heading. "Before you start" becomes the small line above it.
  - **Simulator header, results and Past sittings:** use the label.
  - **Two-line titles on phones:** Past sittings, Today's link and the Battle lobby wrap to two lines (`line-clamp-2`)
    instead of truncating.
- **Admin rows** use the same label.
- **Tests:** `setLabel` and its fixture; the screens listed above render the title.

### Part B — Assigned exams layout (PR 2)

Built on the existing modules (`organize.js`, `useAssignedList.js`, `GroupCard`, `SetRow`, `AdminSetRow`,
`ListToolbar`). No data changes.

#### Learner, Exams › Assigned (phone first)

```
┌ Math · ESAS · EE ─────────────── [By topic | By section] ┐
│ 🔍 Search sets                                    To do ▾│
├──────────────────────────────────────────────────────────┤
│ Continue                                                 │
│  EE Preboard 1   CG2026A        34 min left   [Resume]   │
├──────────────────────────────────────────────────────────┤
│ Whole subject                              2 of 5 done ▸ │
│  ● EE Preboard 1        CG2026A  Preboard · 100 · 6 h  New│
│  ✓ EE Preboard 2        CG2026A  Preboard · 82%           │
├──────────────────────────────────────────────────────────┤
│ Power System Analysis                      1 of 6 done ▸ │
│  Up next: Fault Analysis · Test               [Start]    │
│  Fault Analysis · Test           CG2026A  Test · 50 · 1.5 h│
│  Fault Analysis · Practice Problems  CG2026A  Practice …   │
└──────────────────────────────────────────────────────────┘
```

- **Rows:**
  - **Line 1:** the label in bold, which can wrap to two lines. The status sits on the right: New, Done %, In
    progress, Opens …
  - **Line 2:** small chips for section, item count and time, plus the series chip.
  - **Tap target:** the whole row, at least 44 px tall.
- **Topic cards:**
  - the heading shows "n of m done" with a thin progress bar;
  - **Up next** names the set in full;
  - in By section view, every row still leads with its topic name, through the label.
- **Continue strip:** an unfinished timed sitting sits on top with its time left.
- **Start sheet:** the label is the heading, followed by section · topic, items, time, the pass mark, your best try,
  and Start / Practise.

#### Admin, Admin › Assigned exams

- **Rows:**
  - the same label and chips as the learner rows;
  - a status pill (Draft, Published, Locked, Scheduled);
  - takers and average on the right;
  - the More menu as today.
- **Card headings:** set count and a draft count, e.g. "6 sets · 1 draft".
- **Toolbar:** a status filter (All / Drafts / Published), next to the subject tabs.
- **Unchanged flows:** Sections, Arrange, the builder and Import pack.

**Look check:** Playwright screenshots at 375 px and 1280 px against stubbed data, for both pages in both views,
sent to the owner.

### Part C — Rankings page (PR 3)

**Route:** `/rankings`, lazy-loaded, its own page.

**How to get there:**
- **Phone:** a trophy button in the phone header.
- **Tablet and desktop:** a sidebar item after Progress (`PRIMARY_NAV` gains `rankings` with `bar: false`, and the
  bottom bar skips it).
- **First-run tour:** lists Rankings.
- **Redirects:** `/exams?tab=rankings` goes to `/rankings`. The Exams Rankings tab becomes a link card.

```
Rankings                                   ● 5 online · 12 today
┌ Your standing ───────────────────────────────────────────────┐
│ #7 of 23 · Top 30%            ▲2 since last week             │
│ Overall score 58   ·  3.1 behind #6                          │
└──────────────────────────────────────────────────────────────┘
[ Exams | Overall | This week ]

 #   Name                    Score         
 1  ● Ana R.        Overall  64  ▲1   EE 61 · ESAS 66 · Math 70
 2    Ben T.                 63  ▼1
 …
 7  ● You                    58  ▲2        (highlighted row)
 …
Provisional (not ranked yet)
    Cora L.   64 of 100 questions · needs 12 more EE
```

#### Shared layout

- **Your standing card:** rank of the ranked total, top %, gap to the next place, and change since last week. It sits
  above the tabs and follows the selected tab.
- **Change arrows** (▲/▼ and "since last week") appear on the Overall tab only, since the weekly snapshot holds one
  rank per learner (my call).
- **Rows:**
  - rank, an online dot, the name, the main number, a ▲/▼ change;
  - one quiet line of detail;
  - your own row is highlighted and pinned at the bottom of the screen when it is scrolled out of view.
- **Top three:** a medal-coloured rank number. No podium graphic, to keep the list compact.
- **Paging:** 50 rows a page with "Show more" (the A1 paging). The groups are small, so most lists fit on one page.
- **How rankings work:** a short sheet, reached from a small link, explains each tab in plain words.

#### Tabs

- **Exams:**
  - **Who sees the list (owner, 2026-12-16):** a set's list opens to a learner once they have finished their own
    first timed try, or once the set has closed, and only when at least 3 people have taken it (today's `CLASS_MIN`).
  - **Before that:** the set shows in the picker as "Sit it to see the ranking".
  - **Names:** past tries are included by name.
  - **Start sheet:** the line "Your reviewer sees your first timed attempt" becomes "Your first timed try counts for
    your reviewer and in this set's ranking."
  - **Picker:** lists the timed assigned sets with at least 3 takers, Preboard and Weekly Exam first. The default is
    the newest one the learner can see.
  - **Ranking:** by each learner's first timed try of that set: score %, then less time taken, then earlier finish.
  - **Deleted tries (owner, 2026-12-16):** the 2026-11-26 rule holds here too. A try deleted in Past sittings is
    gone everywhere, and the next try becomes the first. The list therefore reuses `sittingsFor` / `summarize` in
    `services/assignedExams.js`, so it always agrees with the reviewer's Results.
  - **Header:** takers, class average, median and top score.
  - **Data:** comes from `ExamSession` rows tagged with `config.assignedExamId`, which sittings already carry.
- **Overall:**
  - **Score:** the ranking score below, shown as 0–100 on the existing ability scale (`(θ+4)/8`).
  - **Detail line:** the three subject scores.
- **This week:**
  - **Ranking:** graded answers in the current Manila week (Mon–Sun), then accuracy.
  - **Detail line:** accuracy and active days.
  - **Who is listed:** everyone with at least one answer.

#### The Overall ranking score (computed on the server)

- **Input:**
  - **Which answers:** for each learner and subject, the first graded answer to each question in the last 180 days.
  - **Which count as graded, for now:** an answer counts when it has a recorded choice (`selectedAnswer`
    non-empty).
    - The server-graded mark is stripped before saving (`telemetryHelpers.js`), so a recorded choice is the only
      stored stand-in.
    - It covers 12,607 of 14,205 answers (89%). Self-graded flashcards never record a choice.
  - **From PR 3 on:** a new column `QuestionAttempt.serverGraded Boolean @default(false)` is written by telemetry,
    and the query uses `serverGraded OR selectedAnswer <> ''` (my call).
  - **Weight:** each answer weighs `0.5^(age_days / 60)`, so recent work counts more.
- **Item model:**
  - the stored `irtA` / `irtB` / `irtC` when `calibrationN ≥ 30`;
  - otherwise the defaults `irt.js` already uses (a = 1, c = 0.2, b from difficulty 1/2/3 → −1/0/+1).
- **Estimate:**
  - **Method:** EAP (the posterior mean) on a grid θ ∈ [−4, 4], step 0.05, with a N(0, 1) prior and a weighted
    likelihood.
  - **SE:** the posterior standard deviation, with no floor.
- **Per subject:** `cautious_s = θ_s − SE_s`.
- **Overall:** `0.25·Math + 0.30·ESAS + 0.45·EE`, using the cautious values. The weights are the board's, read from
  `SyllabusWeight` with these as the fallback.
- **Ranked when:** at least 100 counted questions in total, and active in the last 30 days (today's rule).
  Everyone else is "Provisional", with what they still need ("64 of 100 questions").
- **Why there is no per-subject minimum (my call):**
  - **The data:** a 30-per-subject bar would rank 1 of today's 23 learners; the 100-total bar ranks 17.
  - **Fairness holds anyway.** A subject with few answers keeps a wide SE and a score near the prior, so its
    cautious score stays low (about −1 with no answers). At 45% weight, an unpractised EE pulls a learner down, so a
    Math-only learner can't top the list.
  - **The detail line** shows a thin subject as "EE: few answers".
- **When it runs:**
  - inside the existing leaderboard rebuild (demand-gated, every 45 s at most);
  - only for users with new attempts since their last computation, tracked by a stored `rankComputedAt`;
  - a full recompute nightly through the existing pg_cron/keepalive path.
- **Cost:** the cost is small at today's size (14k attempts). At 100 learners × 5k attempts, the incremental rule
  keeps each rebuild to the few learners who just studied.
- **Stored on `LeaderboardEntry`:**
  - `rankScore`, `rankSe`, `subjectScores` (JSON), `rankItems`, `provisional`;
  - `weekAnswers`, `weekAccuracy`, `weekDays`;
  - `prevRank` (from a weekly snapshot).
- **Weekly snapshot:** a new small table `RankSnapshot(userId, weekStart, rank, score)`, written by the first rebuild
  of each Manila week. It gives "▲2 since last week".
- **Practice is untouched:** today's `User.thetaRating` stays as it is and still drives practice.

#### Online status

- **Data:**
  - `User.lastSeenAt DateTime?`;
  - `User.showPresence Boolean @default(true)`.
- **Stamping:**
  - **Auth middleware:** stamps `lastSeenAt` at most once per 60 s per user, using an in-memory map of the last write.
  - **Heartbeat:** the client sends `POST /api/presence` every 60 s while the document is visible and online. It
    stops when the app is hidden.
- **Online now:** `lastSeenAt` within 2 minutes and `showPresence`.
- **Active today:** an `ActivityLog` row for today's Manila date and `showPresence`.
- **The header count** ("5 online · 12 today") counts only people who show their presence.
- **Account › Privacy:** a "Show when I'm online" switch.
  - **Hint:** "Others see a green dot when you're online, and 'Active today' after you study."
  - **When off:** others don't see the dot or "Active today". You still appear in rankings.
- **Free tier:** the heartbeat keeps Render awake only while someone has the app open, well within its 750 free hours
  a month.

### Part D — weekly exam packs (content; no code)

- **Recipe:** the same as the preboards: transcribe, re-solve every key in Python, a FIX list, explanations in the
  app's layout, the checker, a live stem check, send as a file, update the docs.
- **Titles:** `Math Weekly Exam <n> (MATH) CG2026A`; ESAS and EE follow the same pattern when their files come.
- **Placement:** section "Weekly Exam", topic "Whole subject", kind exam, published.
- **Time:** Math 300 min, ESAS 240, EE 360.
- **Sources:**
  - **Weekly Exam 1:** the paper has a text layer, and the keys come from the bold choices in the scanned solutions.
  - **Weekly Exam 2:** the paper is scanned, and so are its solutions.
- **Runs** alongside parts A–C, since it doesn't touch the code.

### Part E — app review (a doc, `docs/app-review-2026-12.md`)

- **What it covers:**
  - an inventory of features with real usage numbers (e.g. Battles 97 sittings, last 6 Dec; Printed sets 5, last
    9 Nov; Gauntlet 1 ever);
  - overlaps (six ways to sit a timed exam, several predictors, three handout stores);
  - ranked improvements;
  - how far the free tiers stretch: database 189/500 MB; Render hours; Vercel; and what to do near each limit.
- **Recommendations only:** nothing user-facing is removed in this round.
- **Invisible cleanup allowed in PR 1:**
  - the unused `useFlag` export;
  - `SetRow`'s unused `tag` prop.
- **Listed only, not changed:** the duplicated reminder/keepalive scheduling (pg_cron and GitHub Actions). Changing it
  needs the owner's say on which one stays.

## Order of work

1. **PR 1 (Part A, bugs)** first, since it fixes what the owner sees today.
2. **PR 2 (Part B, layout)** next.
3. **PR 3 (Part C, Rankings)** last. Its migration adds:
   - `lastSeenAt` and `showPresence`;
   - `QuestionAttempt.serverGraded`;
   - the `LeaderboardEntry` columns;
   - `RankSnapshot`.
4. **Part D** runs throughout, as files arrive.
5. **Part E** is committed with PR 1.

**Merging:** each PR is merged by the owner before the next one opens. If one is still open, the next joins it as
more commits.

**Bookkeeping:** `FEATURES.md`, `docs/NEXT_STEPS.md` and `docs/module-packs.md` are updated in the same commits.

**Before every push:**
- frontend and backend suites;
- `lint:ratchet`, build, `check:bundle`, `check:sw`;
- `prisma migrate diff` for any migration.

## Left to the builder

- Component names and file splits inside `features/rankings/`.
- The exact colours of the medal ranks and the online dot, from the existing tokens. Contrast must pass AA in both
  themes.
- The SQL shape of the first-try query and the index that keeps it fast, read with `EXPLAIN`.
- How the stale-snapshot "Refresh" prompt looks.
- Copy for the "How rankings work" sheet, within the plain-words rules above.
