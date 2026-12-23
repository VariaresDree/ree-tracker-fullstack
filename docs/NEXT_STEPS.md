# REE Tracker: where things stand, and what's next

Handoff notes for the next planning session. **The first section below is the latest.** First written 2026-10-13, after
[#143](https://github.com/VariaresDree/ree-tracker-fullstack/pull/143) and
[#144](https://github.com/VariaresDree/ree-tracker-fullstack/pull/144) were merged;
updated for the three releases that followed (branch `claude/jolly-cerf-yz78he`,
section 1).
[`FEATURES.md`](../FEATURES.md) is the complete record of what the app does;
[`ROADMAP.md`](../ROADMAP.md) is the phase plan. This file is the short list.

## Units and tools: future additions

Thermodynamics tools, fluids and mechanics tools, a complex-number calculator mode, engineering economics and more are listed, with how to add them, in [`UNITS_AND_TOOLS.md`](UNITS_AND_TOOLS.md).

## 0o. The current round (read this first)

Six phases, approved by the owner on 2026-12-22:
[`2026-12-22-improvement-list-and-phases.md`](superpowers/specs/2026-12-22-improvement-list-and-phases.md). Each phase
gets a short design, then its own pull request. Phase 1, navigation and status, is
[merged](https://github.com/VariaresDree/ree-tracker-fullstack/pull/451). Phase 2, the Progress page, is
[merged](https://github.com/VariaresDree/ree-tracker-fullstack/pull/452), as are phase 3, lessons
([#453](https://github.com/VariaresDree/ree-tracker-fullstack/pull/453)), the mastery words in Topics (#454), and Habits,
Ways to study and the end of Sets (#455). Phase 4 is merged in two parts:
[profiles and drawn pictures](superpowers/specs/2026-12-23-profiles-design.md) (#457), then [learners' own photos](superpowers/specs/2026-12-23-profile-photos-design.md) with an
admin page and Report (#459). Phase 5, [units and tools](superpowers/specs/2026-12-23-units-and-tools-design.md), is in two batches: one search, grouped
tools and the first fourteen new ones, then the calculator's new modes, a drill, and the older tools on the same screen. Phase 6 (moving
drawings) follows, and battle nights are queued.

- Try a learner's own photo from a real iPhone and a real Android phone: it has only been tried in a desktop browser.

- The empty `PracticeSet` table is unused since #455. Dropping it needs the owner's yes.

## 0n. Handoff, trustworthy forecast round of 2026-12-22

An audit of analytics, saving and the forecast, then a pass over every page. The design and plan are in
[`superpowers/specs`](superpowers/specs/2026-12-22-trustworthy-forecast-and-lighter-sync-design.md) and
[`superpowers/plans`](superpowers/plans/2026-12-22-trustworthy-forecast-and-lighter-sync.md); the design's goals table
has the measured figures.

### What shipped

| Pull request | What it does |
|---|---|
| [#441](https://github.com/VariaresDree/ree-tracker-fullstack/pull/441) | Security updates |
| [#443](https://github.com/VariaresDree/ree-tracker-fullstack/pull/443) | The forecast counts first tries, recent ones most |
| [#444](https://github.com/VariaresDree/ree-tracker-fullstack/pull/444), [#445](https://github.com/VariaresDree/ree-tracker-fullstack/pull/445) | Saving tidied, then practice answers saved in groups |
| [#446](https://github.com/VariaresDree/ree-tracker-fullstack/pull/446) | One scan of the bank for every count |
| [#447](https://github.com/VariaresDree/ree-tracker-fullstack/pull/447) | The ability chart's newest days; a blank isn't a wrong answer |
| [#448](https://github.com/VariaresDree/ree-tracker-fullstack/pull/448) | Exams › Assigned opens quickly |
| [#449](https://github.com/VariaresDree/ree-tracker-fullstack/pull/449) | Interface polish on every page |
| [#450](https://github.com/VariaresDree/ree-tracker-fullstack/pull/450) | PDFs in My files and saved handouts open on phones back to iOS 17.4 and Chrome 119 (before: iOS 26.2 and Chrome 145) |

All of them are merged and live.

### Still owed

- **Grouped saves, seen live.** Nobody had practised since #445 went live when this was written. Once someone has, check
  (read-only) that saves carry several answers and that a session's answered count equals its recorded answers.
- **`NODE_VERSION` 22** on Render › the backend service › Environment (owner).
- **The difficulty scale:** measure it again once ESAS and EE have about 1,000 first tries each. Before running
  `calibrate.js`, note that the forecast and ability would read a calibrated question differently; none is calibrated yet.
- **Mastery already saved** still counts old blanks as wrong until that learner's topics are next rebuilt.
- **PDFs on iOS 16 and older:** they need `Promise.withResolvers` added to the page and to pdf.js's worker. Worth doing if a
  learner reports it.
- **Small ones:** malformed JSON gets a 500 instead of a 400, and the busiest learner's forecast reads about 190 kB.

### Good next rounds

- **Bring learners back:** reminders and return nudges, set aside from this round. Most of the class isn't active, so this
  probably matters more than more tooling.
- **`history:archive`,** with the owner's go-ahead.

## 0m. Handoff, 2026-12-16

This closes the session that ran from 2026-12-01 to 2026-12-16 (Assigned exams, the Coach G packs, then the
rankings-and-assigned spec). Everything below is merged into `main` and live.

### Where things stand

- **Merged and deployed:**
  - [#426](https://github.com/VariaresDree/ree-tracker-fullstack/pull/426) rankings paging, the NEW badge, full set names;
  - [#427](https://github.com/VariaresDree/ree-tracker-fullstack/pull/427) Assigned rows on two lines, tap anywhere to start;
  - [#428](https://github.com/VariaresDree/ree-tracker-fullstack/pull/428) the Rankings page.
- **Rankings page:** migration `20270117000000_rankings_page` applied 2026-12-16 19:33 UTC, with row-level security on `RankScore` and `RankSnapshot`. `RankScore` fills 25 learners per rebuild (24 of 36 an hour after deploy). The first weekly snapshot, and with it the change arrows, comes on the first Monday rebuild with every learner scored.
- **Owner checks done:** Rankings checked on a phone, and the EE Final and EE Preboard 1 explanations approved. Explanation review is empty (0 PENDING).
- **Live content (read-only, 2026-12-16):** 134 assigned sets, all published except `P2026L Math 01 Evaluation Exam`, which the owner holds back.

  | Section | Sets |
  |---|---|
  | Preboard (Math 3, ESAS 2, EE 3) | 8 |
  | Weekly Exam (Math 1 and 2) | 2 |
  | Test or Evaluation | 35 |
  | Practice Problems | 38 |
  | Quizzes | 1 |
  | Topic Check (one per syllabus topic) | 50 |

  The bank holds 29,689 questions and the database is 192 MB (free limit 500 MB; see `docs/app-review-2026-12.md`, Free-tier headroom).
- **Spec `docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md`:** Parts A, B and C are shipped. Part D (the ESAS and EE weekly exam packs) moves to the owner's content session on their own computer.

### Starting the next sessions

- **Content (modules, question sets, weekly exams):** follow `docs/agents/cloud-module-session.md` and the recipe in `docs/module-packs.md`.
  - Each set names its `section` (Preboard, Weekly Exam, Refresher, Test or Evaluation, Practice Problems, Quizzes, Topic Check) and its `topic` (a syllabus topic, or `Whole subject`).
  - Weekly exams use `section: "Weekly Exam"`, `topic: "Whole subject"`, and the board's time for the subject: Math 300 min, ESAS 240, EE 360. They are titled like `Math Weekly Exam 1 (MATH) CG2024A`.
  - Packs never go in the repo (`packs/` and `*.pack.json` are ignored). The repo is public.
- **Code (bugs, features, improvements):** start from the list below, then `docs/app-review-2026-12.md` › Ranked improvements. Rules that held all round:
  - one PR per coherent change, with What / Why / How / Checks / After deploy;
  - `FEATURES.md` in the same commit (CLAUDE.md);
  - the boot bundle under budget (`npm run check:bundle`), with new screens lazy;
  - free tiers only;
  - production writes guarded, and checks read-only.

### Suggested first code round

1. **A podium for the top three on Rankings** (owner's reference image, 2026-12-16, a mobile "Top Players" panel). The image is a style reference only; build it with the app's own tokens and components.
   - **Podium:** three columns above the list, 2nd left, 1st centre (tallest, gold, star or crown), 3rd right (bronze). Each column shows its rank number, the learner's avatar or initial in a ring, and the name under it.
   - **Rows from 4 down:** rounded pills, each with a rank badge, avatar, name, and the score right-aligned.
   - **Period switch** under the list: Weekly / Monthly / All time. Today's tabs are Overall (all time, the ability score) and This week. "Monthly" would be new: first-try correct answers this Manila month, like `/api/rankings/week`.
   - **Global / Friends** at the top of the reference: maps to classes or cohorts (app review #3). Leave it out until cohorts exist.
   - **Keep from today's page:** the Your standing card, the pinned own row, online dots, provisional learners, the Exams tab, and dark and light themes at 375 px.
   - **Files:** `ree-tracker/src/features/rankings/` (`OverallTab.jsx`, `WeekTab.jsx`, `RankRow.jsx`, `StandingCard.jsx`) and `ree-tracker-backend/src/routes/rankingsRoutes.js`.
2. **Push when a scheduled or weekly exam opens** (app review #2). It pairs with the weekly sets now going live.
3. **Deferred minors from the Rankings review** (none blocks learners):
   - The legacy `/api/leaderboard/paginated` still sends `studiedToday` for learners who turned online status off. No current screen calls it, only stale clients. Drop the field for them, or retire the route.
   - The legacy `/api/leaderboard/me` counts every answer, not first tries, in `needed`.
   - Live-path tie ranks: `me.rank` counts the scores above, while rows break ties by `userId`, so tied learners can disagree by one.
   - `respondStale` leaves out `provisional` and `presence` (the client copes).
   - `/api/rankings/exams` has no cache, and `/week` is uncapped.
   - Missing tests: an exam with fewer than 3 takers returns 404; `/week` with a learner who has no rank.
   - Blank answers don't count as a first try (owner's call; deferred).
   - Opted-out learners' activity can still be inferred from a rising streak or answer count (a policy question, not a bug).
4. **Earlier deferred minors** are listed under 0l ("Deferred minors from the final review").

## 0l. Assigned exams round of 2026-12-01

Spec `docs/superpowers/specs/2026-12-01-assigned-exams-round-design.md`, plan `docs/superpowers/plans/2026-12-01-assigned-exams-round.md` (Tasks 1–9 are PR 1; Tasks 10–13, the learner side, are PR 2).

- **PR 1 (admin):**
  - `.coachg/` removed from the repo (it held 348 Coach G Algebra items) and ignored with `packs/` and `*.pack.json`. Old commits still hold it; history was not rewritten (owner's decision).
  - Import pack: all or nothing including sets, one push per import, File / Link / Paste one at a time, problems grouped by item, every item previewed.
  - Proofread view, richer Results (wrong choice picked most, exam order, not taken yet), module-card Publish all / Unpublish all, builder guard, inline errors and move-to-number.
  - Editor keeps 5–6 choices; `PUT /api/questions/:id` saves `type`.
- **Live numbers (read-only, 2026-12-01):** sets exist only for Math (Trigonometry, Analytic Geometry 1 and 2, Algebra, D2026F Quiz No.1); ESAS and EE have none. Two timed tries in total. The Algebra Coach G items still carry the short explanations (the re-done pack was never imported).
- **Content route:** packs come as files now (a session bound to this repo can't make gists): the owner picks them in Import pack › File. Coach G modules arrive as chat attachments (PROBS PDF, plus ANSWER KEY and SOLUTION when there are). The 22 topics with no handout get **Topic Check** sets made from the bank (`docs/module-packs.md` › Topic Check sets from the bank).
- **Part C (learner, same PR #418):** practice counts on Assigned cards ("Practised 120 of 294 · 78% right"; a set practised in full is done), Review last try, Resume an unfinished timed set from its card, a guard before a timed start replaces another unfinished exam, Leave for now with the set's title on screen, set-shaped results (score vs 70%, By subtopic, Take it again, Back to Assigned), and a To do filter in the navigator over 20 items. Not done: opening the Assigned list offline (the per-user SW cache enforces ownership in `services/apiCache.js`; adding a route needs its own change).
- **Content review (2026-12-01):** every key in the live Tests (Trigonometry, Analytic Geometry 1 and 2, Algebra) and D2026F Quiz No.1 re-solved. Two keys are wrong and need the owner's fix in Proofread: Trigonometry - Test item 2 (`88b40199…`, the obtuse angle is 92.28°, no choice matches; 87.85° is keyed) and Analytic Geometry 2 - Test item 48 (`6c16e103…`, the distance is 8.03, keyed 8.08). Three explanation packs (36 + 17 + 53 explanations) were handed over as files; the owner imports them. Practice sets are not yet re-solved. Topic Check packs for all 22 topics with no handout (Math 3, ESAS 10, EE 9; 1,017 items) were handed over as files, as drafts; about 95 bank items with doubtful keys were left out and listed (most in EE Laws, Codes & Ethics, whose items need checking against RA 7920, the PEC and the Magna Carta).
- **Keys fixed in the live bank (2026-12-02, owner's request; each with a `QuestionVersion` LIVE_EDIT snapshot, `via: key-fix-2026-12-02`, explanation back to PENDING):** Trigonometry Test item 2 (92.28°), AG2 Test item 48 (8.03), MMW loan payment (₱23,199.36) and balance (₱522,227.16), AEM matrix inverse, Ashby index (0.0147), the Z-transform and XNOR items (a second correct choice replaced), resistivity (2.60, choices given `$`), the photoelectric stem (photons per second constant), the WESM operator (IEMOP), and the Magna Carta bill deposit (one month). Left for the owner's sources: the RA 11285 designated-establishment item and the other doubtful Laws/OSH items.
- **Practice sets re-checked (2026-12-02):** Algebra 294 (1 fixed: item 5, "16/25 only"), Trigonometry 120 (all right), Analytic Geometry 1 120 (2 stems fixed: item 10's third point is (6, −1), item 29 gets its line $2x - y + 8 = 0$), Analytic Geometry 2 195 (12 fixed: two wrong keys where the right choice was offered, nine keyed choices corrected to the true value, one stem made "two intersecting circles"). Same method as above (guarded UPDATE, `QuestionVersion` snapshot `via: key-fix-2026-12-02`). Explanation packs handed over: Algebra 293, AG2 99, Trig + AG1 46. Repeats noted inside Trigonometry Practice (13/30, 24/42, 28/62, 29/64, 34/57, 74/93/119, 82/83, 87/90, 91/92) are left for the owner to thin out.
- **Coach G Geometry & Complex (2026-12-02):** pack handed over (162 questions; Test 1–50, Practice Problems 1 = 51–167). Left out: 55, 59, 60 (no choice is right as printed), 84 (every choice fits), 135 (key unreachable). Key changed: 80 (53.66). Part 2 handed over the same day (82 questions, 168–250, Practice Problems 2, 164 min); left out: 224 (its vectors aren't printed). Wording fixes listed for the owner (173, 192, 200, 219, 227 and notation); no key changes.
- **Coach G Calculus 1 (2026-12-02):** pack handed over (200 questions; Test 1–50 at 90 min, Practice Problems 51–200 at 300 min). Key changed: 148 (20, not 22). Rebuilt so the printed numbers give the official key, flagged for the owner to keep or drop: 1 (curve $x^2 = 4y - 4$), 34 (altitude 4 cm), 161 (one inner fence each way), 175 (the missing 9). Choice fixes: 9, 63, 81 (a duplicate correct choice replaced), 89, 176, 190.
- **Duplicate stems in the bank (2026-12-02):** the import reused the oldest question with a stem; 22 set items use a newer copy, so the Algebra and AG2 Practice explanation packs were refused ("bank's key is "$17496$" but the pack's is "17496""). Those 22 rows got their explanations directly (`via: dup-fix-2026-12-02`), the two packs were rebuilt without them, and PR #419 lets a pack item carry its bank `id`. Not done: merging the duplicate rows themselves (attempts and sets reference both copies).
- **D2026F Quiz No.1 made to match its handout (2026-12-03):** the owner sent the six QUIZ SET 01 pages. Set positions 48↔50 and 93↔94 swapped into handout order. Restored to the handout: 4 (log form; the handout's own "xy = x + y" misprint stays fixed), 5, 98, dollars in 14/15/24, 79 (midpoint (−2, −4) of (6, −7)), choices of 80, 83, 88, 91, 92, and the stems of 90, 93, 97, whose keys follow the printed numbers (13.86; x² + 12y − 14x + 61 = 0; 9x² + 25y² + 54x + 50y − 119 = 0). Six handout misprints keep the corrected value, each explanation naming the printed one: 44, 47, 52, 58, 68, 72. All 100 explanations rewritten (`via: d2026f-proof-2026-12-03` snapshots) and back in Explanation review as PENDING. Items 76, 85 and 100 are shared with the AG1/AG2 Practice sets, so only their explanations changed.
- **Calculus 1 checked against its handout again (2026-12-04):** the owner re-sent the same three files (byte-identical to Dec 2). 185 of the 200 live items matched the pack; 15 (pack refs 12, 22, 52, 67, 68, 69, 114, 115, 125, 144, 145, 147, 150, 160, 181) and 3 Geometry & Complex items (148, 178, 193) were older `external_ai` bank rows reused for their matching text, showing their own choices and short explanations. All 18 keys were right and none had attempts. The rows now hold the handout version (`via: reuse-fix-2026-12-04`, PENDING), both Calculus 1 sets hash-match the pack, and the import no longer reuses a question whose choices differ.
- **Coach G Calculus 2 (2026-12-04):** two packs handed over. Part 1, Integral Calculus 1 (165 questions): Test 1 (1–50, 90 min) and Practice Problems 1 (51–165, 230 min), keys from the official key except 9 (2/3), 28 (9.07, choice A misprinted 7.09), 39 (4π) and 151 (B swaps x̄ and ȳ); choice fixes 5, 34, 41, 63, 64, 71, 83, 155. Part 2, Integral Calculus 2 (109 questions): Test 2 (1–50, 90 min, keys from SOLUTION 2's red marks) and Practice Problems 2 (51–110, 120 min; **no official key, every item solved here**; 73 left out, word for word item 39). Stems fixed where the handout's own solution flags an error: 22 (line y = −6), 30 (arc y = x²), 40 (x = y²); 42 given its missing bound (latus rectum x = 2); 99 had no right choice (103,500 ft-lb added as D). Item 71 reworded slightly so it doesn't reuse an older bank row with other choices.
- **P2026L Math 01 Evaluation Exam (2026-12-04; renamed from "P2026L Evaluation Exam" before import):** the owner's photos of Powerline Math 1 (Algebra, Trig, Geom) Set B, 100 items with no answer key, became one pack (source `powerline-p2026l`): a published exam set of 99 items at 5 h, every answer solved here. Item 77 left out (no pages-read figure). Fixed so a listed choice is right: 2 (√x − 2/√x = 1), 42 (powers, not multiples), 46 (second angle 34°14′46″, the printed angles summed to 177°), 66 (sixth term 486), 83 ('three times more' = four times); 22's duplicate choice and wording in 3, 36, 38, 44, 64, 97, 98. Items 12, 17, 30, 41, 66, 81, 85 reworded slightly so they don't reuse older bank rows with other choices. Second review pass: 3 says which way the ratio goes, 56 is asked as a question, 65's choices are closed intervals (the stem includes the end points), 95 adds A ≠ C (a circle can also give −1), 88's choices carry % and 80/88 use ₱. Key: 98 is A. The file sent first (`p2026l-evaluation-exam.pack.json`) is replaced by `p2026l-math-01-evaluation-exam.pack.json`.
- **Checked live (2026-12-05):** PR #421 merged (5462cfc). P2026L Math 01 Evaluation Exam is imported: exam, 300 min, published, 99 new rows, every stem and key matching the pack in order. Explanation review holds 490 PENDING, all of them items in assigned sets (Calculus 2 273, D2026F 100, P2026L 99, Calculus 1 15, a few in AG1, AG2 and G&C). A read-only lint found all 490 in the layout: Key idea, worked part, an Answer line giving the key, even `$`, key among the choices. Safe for the owner to approve with Approve all, 50 a page.
- **P2026L item 77 restored (2026-12-05):** the paper prints "Ana owned a book of 340 pages. How many percent of the pages did she read?" with no pages-read figure; web search found no source. 102 pages is supplied (30% is the only choice that gives a whole page count). One guarded transaction inserted the question (`cf472654…`, Algebra, PENDING explanation) as position 77 and updated the set's description: the set now holds 100 items, still 300 min; the 100-item stem/key signature matches the rebuilt pack. Past sittings keep their scores.
- **Coach G Differential Equations pack (2026-12-05):** `differential-equations.pack.json` handed over (179 questions; source `coach-g-cg2026a`): `Differential Equations - Test (MATH) CG2024A` (1–50, 90 min, exam) and `… Practice Problems …` (51–180, 260 min; item 101 repeats Test item 9 word for word, so the set reuses that question). Every key re-solved (sympy for the DEs, Python for the numeric items). Key changes: 75 and 78 (A → D; A doesn't solve either DE). Choices corrected so the keyed choice is right: 39, 65, 160, 167 (no printed choice solved the DE), 44, 45, 48, 110, 118, 123, 127, 173, 177 (values); second right answers removed in 68 and 70; duplicate choices replaced in 30, 69, 70, 121, 151; garbled choices in 46, 66, 102. Stems repaired: 29, 36, 43, 49, 73, 127, 131, 136, 138, 161, 162, 170, 171, 177. Four stems match older bank rows with other choices, so the import adds them as new (PR #421). Owner: import, Proofread both sets, then Approve all in Explanation review.
- **Coach G Engineering Data Analysis pack (2026-12-05):** `engineering-data-analysis.pack.json` handed over (210 questions; source `coach-g-cg2026a`; topic Probability & Statistics, items 198–204 Engineering Data Analytics): `Engineering Data Analysis - Test (MATH) CG2024A` (1–50, 90 min, exam) and `… Practice Problems …` (51–210, 320 min). Keys 1–50 from the SOLUTION (all agree with the working); 51–210 have no official key and were solved here, every one checked in Python. Choices corrected: 4 (0.0536%), 120 (duplicate 1/50), 193 (no choice was right; ₱3.30). Stems repaired so the printed choices fit: 24, 32, 33, 70, 97, 108, 111, 115, 138, 145, 180, 207. Repeated stems reworded so each stays its own question: 35, 44, 156, 170, 178. No stem is already in the bank, so all 210 import as new. Owner: import, Proofread both sets, then Approve all in Explanation review.
- **Coach G Numerical Methods pack (2026-12-06):** `numerical-methods.pack.json` handed over (102 questions; source `coach-g-cg2026a`; topic Numerical Methods & Analysis): `Numerical Methods - Test (MATH) CG2024A` (1–50, 90 min, exam) and `… Practice Problems …` (51–103, 106 min; item 72 repeats Test item 42 word for word, so the set reuses that question). Official key for all 103; every item re-solved in Python with the SOLUTION's conventions (log base 10, radians, relative-error stop), and no key changed. Choices corrected: 10 and 34 (each printed one choice twice; 34's printed choice wasn't the Gauss-Seidel step), 33 (B and D were printed under 82), 40 (a printed 4.419, the fit gives 4.149), 83 (no choice was right; first secant step 2.0588). Stems repaired so the keyed value follows: 3, 5, 17, 25, 31, 54, 55, 61, 66, 81; 63's printed function has its only root at 0, so it is reconstructed as e^(−x) − 2 (root −ln 2 = −0.6931), flagged. No stem is already in the bank. Every Mathematics module is now handed over. Owner: import, Proofread both sets, then Approve all in Explanation review.
- **Coach G Engineering Economy pack (2026-12-06):** `engineering-economy.pack.json` handed over (263 questions; subject ESAS, topic Engineering Economics; source `coach-g-cg2026a`), three sets: `Engineering Economy - Test (ESAS) CG2024A` (1–50, 90 min, exam), `… Practice Problems …` (51–175, 124 items, 248 min; 131 and 140 reuse Test items 19 and 38, 166 repeats 149 and is left out once) and `… Terms …` (handout Terms 1–100, 91 items, 91 min, refs T1–T100; seven repeated terms appear once). Every problem re-solved in Python; every keyed choice is the nearest to the worked value. Key changes: 39 A→B (3.4%), 46 B→A ($955.74), 163 C→D (8.46%); Terms 40→sinking fund, 46→depletion, 61→cost of goods sold, 68→B (a partnership dissolves), 91→engineering economy. Choices corrected: 6 (stem ₱182,400 as the SOLUTION says; ₱43,780.44), 36, 43, 54, 94, 154. Stems repaired: 21, 33, 34, 45, 105, 116, 136, 168; Terms 23 and 65 typos. Terms 26 and 98 left out (doubtful keys); 42, 51, 99 kept, flagged. No stem is already in the bank. Owner: import, Proofread the three sets, then Approve all in Explanation review.
- **Coach G Mechanics 1 (Statics) pack (2026-12-06):** `mechanics-1-statics.pack.json` handed over (263 questions; ESAS, topic Engineering Mechanics; source `coach-g-cg2026a`), three sets: `Mechanics 1 - Test (ESAS) CG2024A` (1–50, 90 min, exam), `… Practice Problems …` (51–165, 114 items, 228 min; 138 repeats 135 and is left out once) and `… Terms …` (99 items, 99 min; Terms 78 repeats 76). Every problem re-solved in Python against the official key and the SOLUTION (1–50). Key changes: 76 C→D (134 N; the printed 146 N fails the force balance), 117 C→D (625 lbs); Terms 18, 19, 31, 32, 62, 66 and 76 (printed "CC") corrected. Item 9 keeps key A (35.1 m, catenary); the handout's solution worked it as a parabola (40.3 m), and the explanation says why. Choices corrected: 32, 42, 43, 69, 73, 79, 93, 130, 135, 151; Terms 46. Stems repaired: 8, 23, 29, 37, 43, 79, 95, 132, 163; the ground-as-directrix sentence added to the catenary items (31, 45, 49, 50, 147, 150, 153, 154). No stem is already in the bank.
- **Coach G Mechanics 2 (Dynamics) pack (2026-12-06):** `mechanics-2-dynamics.pack.json` handed over (192 questions; same subject, topic and source), two sets: `Mechanics 2 - Test (ESAS) CG2024A` (1–50, 90 min, exam) and `… Practice Problems …` (51–200, 144 items, 288 min; 105 and 131 reuse Test items 33 and 28; 106, 151 and 159 repeat 98, 148 and 158 and appear once). No SOLUTION file exists for this handout, so keys rest on the official letters plus my Python working. Key changes: 16 → 2.84 s, 26 → 56.12 ft/s², 104 → 14.63 km. Choices corrected: 17, 34, 35, 59, 80, 88, 96, 154, 167, 171, 174, 178. Stems repaired: 7, 35, 99, 112, 113, 135, 136, 161, 162, 171, 189 (35, 171 and 189 had missing data, supplied as the key needs). Left out: 137 and 179 (missing data), 177 (no choice near the true value). No stem is already in the bank. Owner: import both packs, Proofread the five sets, then Approve all in Explanation review.
- **Coach G Chemistry, Computers & PEC pack (2026-12-06):** `chem-comp-pec.pack.json` handed over (158 questions; ESAS; source `coach-g-cg2026a`; per-question topics Chemistry for Engineers 84, Computer Programming 55, Electrical Standards & Practices 19), two sets: `Chem, Comp & PEC - Test (ESAS) CG2024A` (1–50, 90 min, exam) and `… Practice Problems …` (110 items, 220 min: Chemistry 51–110, Computers 111–150, PEC Calculations P1–P10; 60 and 97 reuse Test items 19 and 45). Every item re-solved in Python against the official key and the SOLUTION (1–50). Key changes: 33 A→C ($3.84\times10^{24}$ atoms; the SOLUTION agrees), 56 D→C (no printed choice was the proton's mass in grams; choice C replaced with $1.672622\times10^{-24}$ g). Choices corrected: 10 (0.2A8), 51 (43.84 g/mol). Stems naming no base reworded: 111–114, 121, 122, 125. Nothing left out. No stem is already in the bank. Owner: import, Proofread both sets, then Approve all in Explanation review.
- **Coach G Physics 1 pack (2026-12-08):** `physics-1.pack.json` handed over (159 questions; ESAS; topic Physics for Engineers; source `coach-g-cg2026a`), two sets: `Physics 1 - Test (ESAS) CG2024A` (49 items, 90 min, exam; item 30 repeats 27 and is left out) and `Physics 1 - Practice Problems (ESAS) CG2024A` (112 items, 224 min; 144 and 150 reuse Test items 12 and 47; 57 and 140 need a figure and are left out). Every key was re-solved in Python with the SOLUTION's constants (G = 6.67e-11, M = 6e24 kg, R = 6400 km, g = 9.81). Key changes: 71 C→A (total mechanical energy), 126 A→B (negative work), 152 C→A (12,000 N/m). Choices fixed: 7 (ft·poundal values divided by 32.2), 51 (kJ), 82 (4.345 MW), 84 (920,000 J), 94/99/113 (duplicate or second-correct choices), 130 (10^20 N), 133 (2471 N). Stems reworded: 8, 55, 66, 81, 83. Checker OK; 0 bank stem matches; no set title clash (only the Physics Topic Check exists).
- **Geometry & Complex practice sets merged (2026-12-08, owner asked):** Practice Problems 1 and 2 are now one set, `Geometry & Complex - Practice Problems (MATH) CG2024A` (`de98a323…`, 194 items in handout order, 2 min per item); the old Practice Problems 2 row (`4ce57ac4…`, never taken) was deleted in the same guarded transaction. With commit 076aabd, a mixed set whose title starts with `<Name> - ` gets its own module card, so Geometry & Complex (and Chem, Comp & PEC) leave Mixed topics once that code is deployed.
- **Coach G Physics 2 pack (2026-12-08):** `physics-2.pack.json` handed over (192 questions; ESAS; topic Physics for Engineers; source `coach-g-cg2026a`), two sets: `Physics 2 - Test (ESAS) CG2024A` (50 items, 90 min, exam) and `Physics 2 - Practice Problems (ESAS) CG2024A` (143 items, 286 min). Items 19 and 24 repeat Physics 1 and reuse those bank rows by `id`; in-handout repeats 63→27, 71→56, 72→53, 109→99, 170→161, 172→92, 176→91 appear once. Every numeric key was re-solved in Python. Key change: 75 B→D (49.5 m/s; the key used 2 kg/m). Choices fixed: 4 (100 m/s, the handout's own 'erroneous choices'), 33 (×10⁻⁵), 161/170 (Tourmaline), 164 (Emission spectrum replaces Visible spectrum), 169/171/175 (total internal reflection), 175 (Relative index replaces Absolute index). Stems reworded or given the missing data: 1, 5, 12, 13, 21, 23, 30 (1100 ft/s), 42 and 81 (one complete cycle), 35/40/50/143/147/148/153/156 (n = 1.33), 67/102/122 (343 m/s), 78, 79, 106. Checker OK; the only bank stem matches are the two intended reuses; no Physics 2 set existed.
- **Topic Checks for all 50 topics (2026-12-08, owner asked):** six packs handed over as files: `topic-checks-{math,esas,ee}-new.pack.json` (28 new sets: Math 12, ESAS 7, EE 9) and `topic-checks-{math,esas,ee}-update.pack.json` (the 22 existing checks, `"replace": true`, same ids and titles). Every set is 50 items, `kind: exam`, at the board's pace (Math 150 min, ESAS 120 min, EE 180 min), and covers every active subtopic of its topic at least twice (631 subtopics, 0 short). Every item carries its `subtopic`. 246 new questions were written where the bank was short (Math 25, ESAS 90, EE 131; source `topic-check-2026`), each key solved and checked by hand; none matches a live stem. Bank items keep their exact text, choices and key and are named by `id`; 617 explanations were rewritten into the layout (`updateExplanations`, so they go back to Explanation review). 79 bank questions with a wrong, doubtful or ambiguous key were left out and listed for the owner (Math 20, ESAS 29, EE 30). **Import order:** the three `-new` packs work on today's main (their subtopics are dropped until 076aabd is deployed, then tagged by SQL or by re-import); the three `-update` packs need 076aabd live, because main strips `replace` and refuses them as "already exists".
- **Topic Checks live and checked (2026-12-08, after PR #422 merged and the six packs imported):** all 50 sets are live, published, 50 items each, and match the packs item for item in order; the 22 existing checks kept their ids. Every key is among its choices; 246 `topic-check-2026` questions are in. 40 reused bank questions had kept an older, wrong subtopic (the import keeps an existing tag), which left 10 subtopics short; they were retagged to the pack's subtopic in one guarded transaction, so every one of the 631 active subtopics now has at least 2 items in its check. Subtopic tags for the other assigned sets: 468 set questions had no tag (the background tagger had asked about all of them and made no pick); 417 were tagged by hand (one Physics 2 Test item plus 416 across Algebra, Probability & Statistics, Analytic Geometry, Computer Programming, Calculus 1, Solid Geometry, DE and others). 52 stay untagged on purpose, mostly Engineering Economy and Mechanics vocabulary items that fit no syllabus subtopic; they show as untagged in By subtopic results until the syllabus gets a general-concepts subtopic.
- **The 79 bank questions left out of the Topic Checks, fixed (2026-12-09, owner asked):** each was re-solved and fixed in the live bank in guarded transactions (matched on each row's current text, choices and key), with a `QuestionVersion` snapshot (`via: flag-fix-2026-12-09`) and a byte-for-byte re-read. 73 were fixed and their explanations rewritten in the layout, so they are back in Explanation review (PENDING). Key changes include: troop length 8 km; conic → single line; implicit derivative sign; centroid stem asks for x̄ (1.8); conical-tank work restated with 9.81 kN/m³ (5,494π kJ); F1 0.900; Ptolemy diagonals 6.694/6.125; population SD; ΔG −474.7 kJ; GEC sizes from PEC Table 2.50.6.13 (250 → 50 mm², 125/150 → 30 mm², 50 → 14 mm², 240 → 50 mm²); EGC for 60 A → 5.5 mm²; time-delay fuses rounded up (20 A, 30 A); conduit fill from NEC Chapter 9 areas (9, 10, 16, 26); working space Condition 2 → 1.0 m; incremental B/C → ₱500,000; YTM 9.23%; Thevenin load power 23.4 W; neutral current 23∠−60° A; Laplacian −20cosθ/r³. Stems were reworded where the item was ambiguous (age puzzle, bridge layouts, ethics canon, EPIRA 43(f), motor-fuse rounding, illuminance now cited to EN 12464-1 and NFPA 101 instead of the PEC). 6 were retired (`isFlagged`, so they leave every practice pool; none was in a set): OSHS rough-work lux, 30 mm² conduit fill, generator sharing by E/X, the 125% generator-bus breaker, the motor combustible-material temperature, and a duplicate office-lux item with a contradicting key.
- **Coach G Strength of Materials pack (2026-12-09):** `strength-of-materials.pack.json` handed over (186 questions; ESAS; topic Fundamentals of Deformable Bodies; source `coach-g-cg2026a`), two sets: `Strength of Materials - Test (ESAS) CG2024A` (46 items, 90 min, exam) and `Strength of Materials - Practice Problems (ESAS) CG2024A` (143 items, 286 min). Test repeats 19, 23, 36, 46 appear once; Practice 103, 153, 181, 198 reuse Test items 25, 26, 6; 112 repeats 80. Left out: 97 (no settled value), 157 (no shear modulus given), 179, 180, 189 (unclear stems or disputed answers). Every numeric key was re-solved in Python and the handout's worked solutions (1-50) were read. Key changes: 7 → 1.2 MPa (shear is the 4 kN reaction, not the 8 kN load), 90 → t, 93 → inversely proportional to area, 139 → negative lateral strain, 152 → 138 mm and 5.19 MW, 171 → roller supports, 195 → 8. Choices fixed: 6 (250 kN·m), 31 (0.000178), 43 (453 kPa), 48 (141.47 MPa, one cross-section), 53, 84 (990 kN, double shear), 85 (29,452 lb), 95 (0.60 ft), 100 (1.39 mm), 127, 132, 164, 191, 192 (one right answer each). Stems reworded: 27, 29, 48, 63, 67, 84, 86, 144, 156 (G = 11.5×10⁶ psi). Checker OK; KaTeX renders every math segment; no bank stem matches and no Strength of Materials set existed.
- **Coach G Thermodynamics pack (2026-12-09):** `thermodynamics.pack.json` handed over (221 questions; ESAS; topic Basic Thermodynamics; source `coach-g-cg2026a`), two sets: `Thermodynamics - Test (ESAS) CG2024A` (49 items, 90 min, exam) and `Thermodynamics - Practice Problems (ESAS) CG2024A` (173 items, 346 min). Test 42 repeats 26 (and its key worked an insulated compression as isothermal), so it appears once; Practice 217 reuses Test 46; 87 repeats 85 and is left out. Every numeric key was re-solved in Python (steam items with IAPWS-97 tables) and the handout's worked solutions (1-50) were read. Key changes: 73 → critical point, 110 → 0.1 to 100 µm, 134 → less volume (Z > 1 at very high pressure), 199 → 940 kJ (steam tables give 936 kJ), 211 → mRT ln(V2/V1). Choices fixed: 3 (°F), 38 (duplicate 42°C), 48 (366.48 K & 660 °R), 109, 124, 126 (8314 J/kmol·K), 130 (erg/(mol·K)), 152, 205 (two right answers), 216 (choices differed only in the third decimal; now the cycle's four volumes, key 7.81 ft³). Stems reworded: 3, 30 (work on the system), 93 (212°F), 103 (c = 0.83), 107, 109, 129 (air), 167 (energy), 200 (asks for the heat removed, which is what its key is), 203 (100 kPa). Checker OK; KaTeX renders every math segment; no bank stem matches; the only set with "thermo" in its title is the Basic Thermodynamics Topic Check.
- **Coach G Fluid Mechanics pack (2026-12-09):** `fluid-mechanics.pack.json` handed over (234 questions; ESAS; topic Fluid Mechanics; source `coach-g-cg2026a`), two sets: `Fluid Mechanics - Test (ESAS) CG2024A` (49 items, 90 min, exam) and `Fluid Mechanics - Practice Problems (ESAS) CG2024A` (189 items, 378 min). No Fluid Mechanics solution file came (the attached SOLUTION was the Engineering Economy one again), so every key rests on the official letters plus re-solving in Python. Test 42 repeats 18 and is left out; Practice 61, 159, 170, 179 reuse Test 3, 6, 16, 17; 161 and 206 repeat 155 and 203; 81, 102, 232 repeat earlier items and are left out. Key changes: 21 → 0.55 ft³/s (velocity-of-approach factor, the 6-in pipe is given), 221 → 7.40 kW (v_f at 110°C). Choices fixed: 27 (254 kPa), 57 (1.16 cm³/g), 84 (duplicate 312,000), 104 (×10⁵ Pa), 122 (Stokes 0.0545 cm/s), 135 (1333 MPa), 141 (1830 ft, Boyle's law with absolute pressure), 152 and 210 (two true answers), 175 (15.8 mm), 188 (units), 237 (choices were velocities; now discharges). Stems reworded: 31 (face area), 148 (contact angle 140°), 150 (specific weight), 191 (kg/m³), 221 (8 kg/s), plus small wording on 17, 18, 23, 136, 138. Checker OK; KaTeX renders every math segment; no bank stem matches; the only set with "fluid" in its title is the Fluid Mechanics Topic Check. ESAS Coach G modules are now all handed over.
- **Coach G DC Circuits pack (2026-12-09):** `dc-circuits.pack.json` handed over (226 questions; EE; topic Electric Circuits 1; source `coach-g-cg2026a`), two sets: `DC Circuits - Test (EE) CG2024A` (50 items, 90 min, exam) and `DC Circuits - Practice Problems (EE) CG2024A` (176 items, 352 min). The SOLUTION covers 1-50 and marks 3, 11, 15 and 29 erroneous; each was repaired (3: the 14-V emf, 11: the third 10 Ω, 15 and 29: choices). Left out: 65 (data give 227 m, key 0.873 m), 122 (three defensible answers), 131 (no sound answer), 176 (R_B not determinable). Key changes: 60 → 5.0 A, 127 → longer conductor, 200 → 1.5 Ω, 203 → 14.4 Ω (choice added), 219 → 63 V (choice added). Choices fixed with the key kept: 13 (conductivity ×10⁷, choices 12.93-42.93 µΩ), 110 (2020°C), 148 (duplicate), 165 (40 Ω), 188 (180 W), 189 (3600 W), 196 (11.29 A), 197 (11.25 A). Data supplied where missing: 3, 11, 100 (−234.5°C), 204 (12.1 A line current), 218 (70 W), plus stem/unit fixes on 4, 14, 51, 59, 108, 169, 180, 190, 202, 211-216. Checker OK; KaTeX renders every math segment; no bank stem matches (127 reworded off a generic stem); the only set with "circuits 1" in its title is the Electric Circuits 1 Topic Check. First EE module handed over.
- **Coach G Electrostatics pack (2026-12-09):** `electrostatics.pack.json` handed over (212 questions; EE; topic Electromagnetism, with the network-theorem items 51-60 under Electric Circuits 1; source `coach-g-cg2026a`), two sets: `Electrostatics - Test (EE) CG2024A` (50 items, 90 min, exam) and `Electrostatics - Practice Problems (EE) CG2024A` (164 items, 328 min). DC Circuits is live (both sets found in the bank). Items 4, 52 and 53 repeat DC Circuits 197, 172 and 196: the pack names those live rows by id. Practice 107 and 139 reuse Test 50 and 21; 198 is left out (no second value given). Key changes: 13 → 1.25×10⁻³ N (a plate feels only the other plate's field, QE/2; choice added), 40 → 3.5×10⁻⁶ C (the handout's own solution), 74 → force zero everywhere (choice reworded), 126 → 200 V/m. Choices fixed with the key kept: 5 (3.2×10⁻¹⁹ J), 14 (0.67×10⁻³ C; the solution leaves it unsolved), 25 (µF → nF), 83 (×10⁻¹⁵ N), 173 (wording). Stems fixed: 31 (sulphur slab), 43 (radius 10 cm), 46 (insulation 1.25 cm, as the solution uses), 117 (B = −4 nC supplied), 125 (30 N/C), 137 (diameters swapped), 152 (practical capacitor left a long time), 172 (asks where the energy resides), 203 (4000 µC). Checker OK; KaTeX renders every math segment; no other bank stem matches; no set with "electrostat" in its title.
- **Coach G Electromagnetics pack (2026-12-09):** `electromagnetics.pack.json` handed over (283 questions; EE; topic Electromagnetism; source `coach-g-cg2026a`), two sets: `Electromagnetics - Test (EE) CG2024A` (49 items, 90 min, exam) and `Electromagnetics - Practice Problems (EE) CG2024A` (237 items, 474 min). Electrostatics is live (both sets found). Test 32 repeats Test 24 and is left out; Practice 58, 79 and 145 reuse Test 8, 3 and 48; 98 and 287 (repeats of 95 and 185) and 288 (garbled, no sound answer) are left out. Key changes: 135 → 20 m (l = e/Bv), 174 → tesla, 253 → higher (an air gap has more reluctance), 281 → proportional to I² (the misprinted “7” choice restored). Choices fixed with the key kept: 18 (dipole moment NIA = 0.691 A·m²; the handout's own solution multiplied by cos 60°), 31 (H → mH; stem now says parallel, fields opposing, as its solution works), 99 (264 µN), 107 (0.44 → 1.44 T), 109 (µH → ×10⁶ /H), 138 (H → mH), 203/204 (R vs r). Second correct choices replaced so only one is right: 170 (N/A² → N/A), 173 (Fleming's right → left hand rule), 263 (flux density → magnetic flux), 286 (ampere-hour → ampere); 186 reworded (equal and opposite). Stems fixed: 13, 51 (angle wording), 97 (asks the radius), 107, 108, 199. Checker OK; KaTeX renders every math segment; step parse clean; no bank stem matches; no set with “electromagnet” in its title. The owner re-sent the key and solution mid-build; both are identical to the files used.
- **Coach G AC Single Phase pack (2026-12-09):** `ac-single-phase.pack.json` handed over (250 questions; EE; topic Electric Circuits 2; source `coach-g-cg2026a`), two sets: `AC Single Phase - Test (EE) CG2024A` (50 items, 90 min, exam) and `AC Single Phase - Practice Problems (EE) CG2024A` (203 items, 406 min). Electromagnetics is live (both sets found). Practice 74, 134 and 135 reuse Test 40, 24 and 5; 156 and 158 (repeats of 155) are left out. Key changes: 5 → 154.45 Ω (the handout's own solution agrees), 70 → 6 V (stem now asks for the ac component's peak; the key gave peak-to-peak), 71 → 12.7 A (half-cycle average, not rms), 80 → 6 A (rms of dc + harmonics), 204 → series RL (equal R and X give 0.707, not 0.5), 235 → e₂ lags e₁, 240 → unity (dc form factor), 247 → more heat (rms 1.11 A). Choices fixed with the key kept: 6 (25.3 µF), 36 (226.3 Ω; the solution marks its own choice erroneous), 50 (7.682 A, as its solution), 52 (period 1.33 ms), 90 (11.65 A), 92 (3.34 A), 146 (126.7 µF), 161 (Hz, stem 120 kHz), 166 (lead, not lag), 170 (0.959), 176 (34.95∠−81.40°), 179 (25.41 Hz; the key subtracted branch currents arithmetically), 182 (18.97 A total; the key was one branch). Stems fixed: 44 (200-V supply, as its solution), 46 (series R–L load), 67 (half cycle), 87 and 104 (frequency stated), 102 (3072 W), 125 (0.318 H), 171 (20∠−60° A), 206/207 (figure replaced by “series RLC”), 209 (R < X_C). Checker OK; KaTeX renders every math segment; step parse clean; no bank stem matches; no set with “single phase” in its title.
- **Coach G AC 3-Phase pack (2026-12-09):** `ac-three-phase.pack.json` handed over (223 questions; EE; topic Electric Circuits 2; source `coach-g-cg2026a`), two sets: `AC 3-Phase - Test (EE) CG2024A` (49 items, 90 min, exam) and `AC 3-Phase - Practice Problems (EE) CG2024A` (178 items, 356 min). AC Single Phase is live (both sets found). Test 45 (a repeat of 3, with a wrong key) is left out; Practice 51, 58, 70, 84 and 170 reuse Test 43, 39, 39, 3 and 9; repeats 62, 73, 87, 96, 99, 110 and 143 are left out; 53, 103, 152 and 169 are left out as unsound (garbled angles, an answer above the possible maximum, pf 0 not offered). Key changes: 2 → 88% (the handout's solution agrees; stem says the 15 kVA is the whole bank), 12 → 180 kW (artificial neutral reads P/3; solution agrees), 34 → 230 V (solution agrees), 225 → 360°/n, 234 → inductive motors. Choices fixed with the key kept: 61 (0.946 replaces a near-equal 0.966), 63 (duplicate choice), 95 (8.00 kW), 101 (1743 W), 141 (15.07 A; the key subtracted the motor currents), 164 (29,275/22,325 W), 179 (73.84 kVAR; the key rounded √3·75 to 130), 230 (V_CA = 230∠150° V). Stems fixed: 24 (delta capacitor bank), 44 (60 Hz), 56 (neglect losses), 61 (0.6 pf), 89 (lags the phase voltage), 90 (line-to-neutral at the load), 146 (three-wire, no neutral), 165 (current coils in lines 1 and 2), 166 (delta), 172 (T-method), 180 (746-W hp), 181 (0.95 leading). Checker OK; KaTeX renders every math segment; step parse clean; no bank stem matches; no set with “3-phase” in its title.
- **Coach G Transient & LC pack (2026-12-09):** `transient-lc.pack.json` handed over (166 questions; EE; topic Electrical Transient Analysis, items 175–178 Instrumentation & Control; source `coach-g-cg2026a`), two sets: `Transient & LC - Test (EE) CG2024A` (48 items, 90 min, exam) and `Transient & LC - Practice Problems (EE) CG2024A` (126 items, 252 min). AC 3-Phase is live (both sets found, published 2026-12-09). Test 24 and 26 (repeats of 2 and 42; 26's key was also wrong) are left out; Practice 63, 68, 73, 92, 100, 111, 123 and 130 reuse Test 32, 37, 49, 50, 41, 10, 2 and 11; repeats 69 and 132 are left out. Key change: 158 → 5 V (the inductor's emf equals the capacitor's pd around the loop). Choices fixed with the key kept: 112 (1.64 A), 149 (critical resistance 141 Ω; the handout used 4L/C), 152–156 (duplicate “T” becomes T/8), 170 (0.25 C, the source's answer, was missing), 171 (3.8 A, a slipped decimal). Stems fixed: 19 (initial current), 96 (a real, leaky capacitor), 105 (current at 0.01 s; choices are amperes), 125 (shorted at the steady value I), 128 (dc supply), 131 (steady current; choices are amperes), 133 (garbled), 146 (10⁵ Hz), 160 (maximum charge). Checker OK; KaTeX renders every math segment; step parse clean; no bank stem matches; the only “transient” set is the Topic Check.
- **Coach G DC Machine pack (2026-12-09):** `dc-machine.pack.json` handed over (253 questions; EE; topic Electrical Machinery 1). Sets: `DC Machine - Test (EE) CG2024A` (50 items, 90 min) and `… Practice Problems …` (209 items, 418 min; 68, 127, 166, 208, 227, 236 reuse Test items). Key changes: 34→D, 67→A, 137→C (choice fixed to 215.4 V), 141→B, 148→B, 269→D; conceptual 71→B, 115→B, 154→C, 165→B, 173→D, 187→B, 193→A, 202→A, 231→C, 262→D. Items 136–141 now count the series-field copper loss (the handout left it out): choices fixed for 138, 139, 140. Other choice fixes: 8, 13, 61, 107, 205, 234; stem fixes: 8, 22, 32, 34, 52, 56, 124, 132–135, 147, 185, 211, 240 (247's Ra read as 0.15 Ω). Left out: repeats 167, 184, 201; doubtful 66, 91, 114, 155, 203, 213, 221, 230. Live check: 0 stem matches, no DC Machine set. Transient & LC confirmed live (Test 48, Practice 126). Imported by the owner (live).
- **Coach G Transformer 1 pack (2026-12-09):** `transformer-1.pack.json` handed over (252 questions; EE; topic Electrical Machinery 1). Sets: `Transformer 1 - Test (EE) CG2024A` (50 items, 90 min) and `… Practice Problems …` (207 items; 51, 52, 139, 162, 170 reuse Test items 50, 10, 16, 44, 26). Key changes: 41→B, 48→B, 59→A, 222→A. Choice fixes: 41, 59, 87, 97, 101, 136. Stem fixes: 41 (1:5 step up), 58 (50 Hz), 65, 87 (R1, LV short-circuited), 123 and 149 (constant flux density), 168 (100 W), 262 (2000 V). Left out: repeats 106, 173, 247; doubtful 116, 151, 189, 211, 225.
- **Coach G Transformer 2 pack (2026-12-09):** `transformer-2.pack.json` handed over (224 questions; EE; Electrical Machinery 1; no solution file, so every key rests on my own working). Sets: `Transformer 2 - Test (EE) CG2024A` (50 items, 90 min) and `… Practice Problems …` (183 items; 56, 66, 72, 104, 105, 117, 124, 155, 191, 198 reuse Test items). Key changes: 118→B, 149→B (delta-delta: 115 A), 163→B (zigzag gives zero-sequence a path), 168→C (handout lists the cooling methods in another order than its key assumed), 211→A (choices reworded). Choice fixes: 27 (19.2 MW), 35 (147.7 kVA), 38, 108, 112, 114, 115, 118, 148, 173 (140 A), 205 (kW), 228, 239, 245. Stem fixes: 94 (negligible R), 98, 112, 116 (garbled; reconstructed as a 30-MVA load), 133 (step-up), 166 (Dyn11), 173, 203, 205, 211, 216 (0.8 pf, line current). Left out: same-set repeats 125, 140, 204, 215, 240; cross-module repeats 161, 192 (AC 3-Phase 142, 186) and 221, 222, 233, 242 (Transformer 1 62, 120, 115, 190). Live check: 0 stem matches, no Transformer set. Imported by the owner (live; checked 2026-12-10: Transformer 1 Test 50 + Practice 207, Transformer 2 Test 50 + Practice 183, all published).
- **Coach G Synchronous Machine pack (2026-12-10):** `synchronous-machine.pack.json` handed over (209 questions; EE; topic Electrical Machinery 2; the handout's SOLUTION covers Test 1–50). Sets: `Synchronous Machine - Test (EE) CG2024A` (50 items, 90 min) and `… Practice Problems …` (165 items; 65, 66, 68, 77, 109, 212 reuse Test items 22, 3, 33, 23, 27, 6). Key changes: 75→D (a 160° pitch removes the 9th harmonic), 181→A (rotor slows, then resynchronizes), 189→C (reluctance torque keeps it at synchronous speed), 193→B (rotor mmf to resultant flux), 213→D (468.9 V rounds to 469 V). Choice fixes: 29 (0.836, as the SOLUTION works it), 46, 82 (−10.1%), 88 (4746.1 V), 108 (439 V), 138 (3.31 Ω), 146 (duplicate choice), 149 (MW values were ten times too large), 156, 165 (66.67 kW), 173 (no rpm), 203, 204 (internal angle), 207 (75,210 W), 218. Stem fixes: 5, 17 (j3 Ω, as the SOLUTION uses), 46 (equal full-load speeds), 64, 87, 88, 91 (900 V per phase), 102 (250 A rated current, implied by the key), 110 (8 MVAR), 123, 143, 162 (4250 kW), 168, 176 (AC supply), 196, 203, 213. Left out: 76 (every statement true), 95 (misprinted copy of 96), 147 (two defensible answers), 179 (no load given), 113 (repeats AC 3-Phase 112). Live check: 0 stem matches, no Synchronous set. Imported by the owner (live; checked 2026-12-10: Test 50, Practice 165).
- **Coach G Induction Motor pack (2026-12-10):** `induction-motor.pack.json` handed over (213 questions; EE; topic Electrical Machinery 2; the handout's SOLUTION covers Test 1–50). Sets: `Induction Motor - Test (EE) CG2024A` (50 items, 90 min) and `… Practice Problems …` (167 items; 90, 96, 123, 167 reuse Test items 26, 27, 45, 14). Key changes: 133→C (150 hp at 676.8 lb·ft gives 1164 rpm, 3.00% slip; choice C set to 3.00%), 159→C (a bigger air gap lowers the power factor; the magnetizing current rises). Choice fixes: 17 (0.24 Ω, as the SOLUTION works it), 36 (85.75 W, the SOLUTION's own value), 46 (kW, not W), 91 (pf choices above 1 replaced), 98 (57.6 A), 135 (duplicate choice), 182 (wye-delta line current is one-third: 101 A), 192 (two names for the same test), 217 (rectangular hyperbola). Stem fixes: 29 (stator loss 1,000 W and motor input, as the SOLUTION has), 34, 36, 175 (output, not developed power), 42, 65, 66, 76–79 (frequency and poles the keys assume), 87, 98, 102, 182 (losses neglected), 91 and 92 (garbled questions restored from their keys), 100 (cost in Php), 141, 143, 169, 171, 183, 188 (core-loss resistance; it repeated 187), 217. Left out as repeats: 117, 124, 161, 174, 179, 196, 216; left out: 194 (no defensible answer). Live check: 0 stem matches, no Induction Motor set. Imported by the owner (live; checked 2026-12-10: Test 50, Practice 167).
- **Transformer 1 and 2 moved to Electrical Apparatus & Devices (2026-12-10, owner's request):** the 476 distinct questions of the four sets (`Transformer 1/2 - Test/Practice Problems (EE) CG2024A`; none in any other set) now have topic Electrical Apparatus & Devices (`topicId` and the `subtopic` topic-name column), so the sets sit on that module card. Their Electrical Machinery 1 subtopic tags were cleared, as the editor does when a question changes topic (`untagIfMoved`); Apparatus has no transformer subtopics apart from Instrument Transformers. One guarded transaction (476 rows, all on Machinery 1, no other set), each row's old topic, subtopic and tag kept in `QuestionVersion` (`via: topic-move-2026-12-10`); re-read: 476 on Apparatus, 0 tagged, 476 snapshots.
- **Coach G Power Plant & Illumination pack (2026-12-10):** `power-plant-illumination.pack.json` handed over (215 questions; EE; topics Power Plant Engineering, and Electrical System & Illumination Design for 26–30 and 197–230; the handout's SOLUTION covers Test 1–50). Sets: `Power Plant & Illumination - Test (EE) CG2024A` (50 items, 90 min), `… Practice Problems …` (88 items: 51–107 and 197–230; 69, 71, 88, 106 reuse Test items 1, 42, 17, 43) and `… Terms …` (81 items: 108–196, 1 min each). Key changes: 40→D (it repeated Test 36; now asks the load factor, 61.7%), 98→A (253 kW), 122→C (draft tube: runner exhaust to tailrace), 129→A (generator efficiency is the higher), 165→B (hydro is the most efficient), 175→D (choices rewritten), 187→B (a lower water price raises the hydro share), 201→B (0.07 lux), 226→B (Bunsen photometer), 229→C (14 luminaires; 28 counted lamps). Choice fixes: 2 (kcal), 29 (4.93 lux, the SOLUTION's value), 33 and 91 and 58 (duplicate choices), 53 (km²), 57 (10^12 ft³), 82 (217.9 MW), 83 (176 days), 93 (per kWh), 155, 198 (35,714 lm). Stem fixes: 51, 52, 53, 59 (method or formula the key uses), 57 and 58 (data from other problems written in), 86 (10,000 Btu/lb), 94 and 101 (2.88×10^6 cal/kWh, coal 7,200 kcal/kg), 96 (30 billing days), 104 (load factor over operating days), 105 (average load), 154 (diversity factor the right way round), 159, 166, 180 (50 Hz), 209 (200 lux). Left out: repeats 74, 84, 90, 167, 171, 189, 194; doubtful keys 127, 140, 170, 183. Live check: 0 stem matches; only the two Topic Check sets have these topic names.
- **Coach G Transmission Line pack (2026-12-10):** `transmission-line.pack.json` handed over (225 questions; EE; topic Power System Analysis, with relay/breaker items under Power System Protection and five distribution items under Distribution Systems & Substation Design; the handout's SOLUTION covers Test 1–50). Sets: `Transmission Line - Test (EE) CG2024A` (50 items, 90 min), `… Practice Problems …` (81 items: 51–133; 63, 66, 67, 112, 125 reuse Test items 45, 28, 7, 16, 47) and `… Terms …` (101 items: 134–240, 1 min each; 148 and 240 reuse Practice 94 and 77). Key changes: 115→C (Ferranti: $V_s < V_r$), 140→C (series capacitors help both kinds of stability), 169→C (regulation ∝ 1/V²), 208→B (corona always gives radio interference), 209→C (stranded; choice B ACSR became "hollow conductor"), 236→B (incremental loss can be either sign). Choice fixes: 87 (V→kV), 90 (12.68 kV), 98 (79.55% pf), 166 (surge impedance takes R as zero), 178 (ln restored), 190 and 202 (a second correct choice replaced). Stem fixes: 39 (whole 100 km line), 40 (impedance is the total, as the SOLUTION uses), 44 (phase voltage; C ×10⁻⁶ S), 55 (GMR 0.0314 ft), 81 (0.575 in), 88 (15,000 kW), 89 (11 kV at 0.8 pf, missing from the handout), 95 (kV), 109, 118–124 (60 Hz), 178 (coaxial cable). Left out: 83 (repeats 78), 103 (no load given); doubtful keys 154, 167, 171, 186, 233, 237. Live check: 0 stem matches, no set titled Transmission. With this, every Coach G EE module has been handed over.
- **Coach G Fault Analysis pack (EE 14, 2026-12-10):** `fault-analysis.pack.json` handed over (206 questions; EE; topic Power System Analysis, with relay, breaker, fuse and surge items under Power System Protection and the welding items under Electrical Apparatus & Devices; the handout has no Terms heading, and its SOLUTION covers Test 1–50). Sets: `Fault Analysis - Test (EE) CG2024A` (49 items, 90 min; 45 repeats 20 and is left out) and `… Practice Problems …` (160 items: 51–230; 79, 89, 93 reuse Test items 10, 34, 13; repeated terms 183, 189, 205, 216, 221–225 appear once). Key changes: 138→B (sparkover, the IEEE term for a gap discharge), 140→C (the MHO relay is the inherently directional one), 149→C (arcing contacts protect the main contacts), 186→A (MHO is the relay most affected by arc resistance). Choice fixes: 55 (11,792 A) and 60 (3,906 A), where the handout used the wrong line-to-line formula; 68 (10,040 A); 91 (per unit, not ohms). Stem fixes: 7 ($a^2 + a + j$, as the SOLUTION's working uses), 19 (G2 is 0.10 pu, not 10 pu), 23, 26, 63, 80 (the fault current is the ground current $3I_0$), 67 (the 0.30 p.u. is the whole motor branch), 74 (30 kV), 176 (reworded); 62 anonymised. Left out: 78 (no question printed), 94 (no data), 111 (no choice matches the data); doubtful keys 104, 141, 146, 150, 172, 173, 184, 226. Live check: 0 stem matches, no set titled Fault; the Transmission Line sets are now live.
- **Sections and syllabus topics (2026-12-11, PR #425):** every assigned set now stores its section and syllabus topic (migration `20270115000000_assigned_exam_sections`, which seeds Preboard, Weekly Exam, Refresher, Test or Evaluation, Practice Problems, Quizzes and Topic Check and places the live sets; Fault Analysis goes under Power System Analysis). Both lists read By topic (Whole subject first, then the syllabus) or By section; the admin moves sets from a row's More or a card's Arrange, and manages sections in Admin › Assigned exams › Sections. After deploy: a read-only check that every set has a section (0 without) and that Fault Analysis Test and Practice sit under Power System Analysis; then the owner creates a section, moves a set, reorders a card and checks Exams › Assigned shows the same. Next content: the Coach G Preboards (Math, ESAS, EE) as packs with `"section": "Preboard", "topic": "Whole subject"` (docs/module-packs.md), once the owner sends the files.
- **Coach G Math preboards (2026-12-11):** three packs handed over, each one set `section: Preboard`, `topic: Whole subject`, exam, 300 min, per-question topics: `Math Preboard 1 (MATH) CG2024A` (100 items; keys from the paper's solutions, all re-solved; choice fixes 37, 85, 92 and stem fixes 69, 81, 93), `Math Preboard 2 (MATH) CG2024A` (100 items; **key change 33 D→C**, y′ = y/(2x) for y² = cx; stem fixes 4, 12, 20, 28, 59, 75, 91, 99; choice fix 42) and `Math Final Preboard (MATH) CG2024A` (Aug 17 2024 Set A, 100 items; the paper's bold letters are its key; 37 and 77 repeat 7 and 17 and are kept, slightly reworded so each stays its own question; **key changes 58 C→A** (10 workers as printed) **and 67 B→A** (the wheel's centre is 3.80 ft, the key ignored the radius); keyed choices corrected 24 ($896), 43 (2.35), 93 (0.3750), 95 (17.1 m); stem fixes 8, 9, 15, 25, 44, 48, 53, 69, 82; garbled choices rebuilt 18, 27, 65, 74, 87). Imported 2026-12-11: all three are live under Preboard, Whole subject, 300 min, 100 items each; the Math Final matches the pack in order (stem signature) and every key is one of its choices. (An earlier build of the Final left out 37 and 77 as repeats and had 98 items; they were restored before import.)
- **Coach G ESAS and EE preboards (2026-12-11):** three more packs handed over, same layout (`section: Preboard`, `topic: Whole subject`, exam, per-question topics):
  - `ESAS Final Preboard (ESAS) CG2024A` (Aug 17 2024 Set A, 100 items, 240 min, the paper's 2–6 PM sitting; **key changes 9 C→A** (rupture stress is a stress, not a load) **and 63 A→C** (`A(:,2)` is the column [2; 5; 8]); keyed or duplicate choices fixed 13, 26, 36, 39, 53, 89; stems fixed 2, 3 (flagged doubtful), 12, 21, 27, 28, 61, 64, 68, 75, 86, 91).
  - `ESAS Preboard 2 (ESAS) CG2024A` (100 items, 240 min, the board's ESAS session; the paper gives no time; **key changes 9 A→B** (0.301 M: the solution's mass includes the NaCl) **and 95 A→B** (sound is faster in water because of its bulk modulus); choices fixed 36, 43, 54, 67, 70, 72; stems fixed 11, 41, 43, 76, 80, 91).
  - `EE Preboard 2 (EE) CG2024A` (100 items, 300 min, the board's EE session; no key changes; stems set to the values the paper's own working uses where it marks the printed one erroneous: 9 (60 MW), 37 (500 primary turns), 57 (load 96 kW + j107 kVAR), 66 (Z33 = j0.30), 78 (1200 MW), 80 (115-V, 15-A circuits); keyed choices corrected 43 (0.301 + j0.666), 51 (j1.20 pu), 83 (3.8 A); a second right answer removed 95; wording 5, 7, 10, 23, 39, 41, 52; 46 (oil moisture 0.5%) kept as the review's figure, flagged doubtful).
  - Live check: no ESAS or EE preboard set exists; 1, 6 and 10 of their stems are already in the bank (reused only where the choices match). ESAS Final 3 and ESAS PB2 share two stems; the second import reuses the first's row when the choices match. No Preboard 1 file for ESAS or EE yet.
- **Coach G Math weekly exams (2026-12-16):** two packs handed over, each one set `section: Weekly Exam`, `topic: Whole subject`, exam, 300 min (the board's Math sitting; the papers give no time), 100 items, per-question topics. `Math Weekly Exam 1 (MATH) CG2024A` (keys from the bold choices in the solutions, all re-solved, no key changes; degree signs printed as "1/2" read as degrees in 3, 51, 55; choice fixes 5, 28, 63, 82; stem fixes 12, 21, 62, 69, 80, 94, 100). `Math Weekly Exam 2 (MATH) CG2024A` (scanned paper and solutions; no key changes; stems fixed to match the paper's own solutions 2, 24, 49, 58, 73, 78, 98; point-on-curve fixes 28, 40, 56 (56's "−2" is supplied here, the derivative and key are unchanged); 67 says the tree leans toward the observer (the key needs it); 85 read as √3 − 2i; choice fixes 54, 60; "1/2" degree signs in 3, 5, 6, 8, 35, 46, 70, 82). Live stem check: Weekly Exam 2's five bank matches (8, 16, 34, 77, 86) all have other choices, so they import as new questions with a warning.
- **Coach G EE Final Preboard and EE Preboard 1 (2026-12-16):** two more packs handed over, same layout; the ESAS and EE preboards are now all handed over.
  - Live (read-only): the Math preboards, ESAS Final, ESAS PB2 and EE PB2 are imported. EE PB2 went in at 300 min; the EE Final's paper sets the EE sitting at 8 AM–2 PM, so the live set was moved to 360 min (guarded update on `timeLimitSecs` 18000 → 21600 and its description).
  - `EE Final Preboard (EE) CG2024A` (Aug 18 2024 Set A, 100 items, 360 min): **key changes 4 A→B** (an unloaded salient-pole motor keeps running at the same speed on reluctance torque) **and 66 D→B** (16.94%); choices rebuilt 14 (11.2 m, ρ = 1.225 and the Betz limit stated), 62 (26.6 kW), 64 (0.030 pu), 65 (7,200 W), 78 (2T), 88 (Ic2 = 8.85∠−1.4°), 91 (3.8 A); stems reworded 36, 40 (50 Hz), 48 (zero-sequence component), 52, 70 (mWb), 84, 85. 7, 38, 46 and 91 reuse PB2 rows. 71, 75 and 81 share a stem with older bank rows whose choices differ, so the import adds them as new questions (warnings expected).
  - `EE Preboard 1 (EE) CG2024A` (100 items, 360 min): no key changes; choices fixed 8 (46.15 − j69.23), 23 (62.03∠36.59°, the paper's own working), 47 (phase angle meter, also right, replaced by frequency meter); stems 61 (Vca), 62 (5-kW load, as the paper's working says), 94 (1.2 kV at the load terminals); wording 7, 22, 30, 41, 51, 58, 68, 100. 2 and 6 reuse PB2 rows, 27 and 66 the Final's; 10, 28, 35 and 37 reuse bank rows with the same choices.
- **Rankings paging, the NEW badge and set names (2026-12-16, PR 1 of the rankings-and-assigned spec):** Rankings follow the server's snapshot cursor with server ranks and a "Rankings updated · Refresh" prompt when the list is rebuilt between pages; the Assigned NEW badge clears once the tab is opened (`User.assignedSeenAt`, `POST /api/assigned-exams/seen`); set names read "Algebra · Test" with the series (CG2024A) as a chip on every screen; unused `useFlag` and `SetRow` `tag` removed; December app review in `docs/app-review-2026-12.md`. Spec `docs/superpowers/specs/2026-12-16-rankings-and-assigned-design.md` (Parts B and C are PRs 2 and 3).
- **Assigned exams: finding a set in a long list (2026-12-10, owner's request; PR from `claude/admiring-ride-u25u72`):** with about 40 sets in 15–18 module cards a subject, both lists (Exams › Assigned and Admin › Assigned exams) get a Topic picker, a Search across every subject (title, module or topic), cards folded to one line when there are more than 3 (the learner's shows progress and the next set with Start or Resume; the admin's names its sets and drafts), Open all / Fold all, and the subject and topic in the address. The learner list offers an unfinished timed set at the top, and a Topic Check sorts after its topic's handout sets. Measured on a stubbed EE list at 375 px: 9,382 px of scrolling becomes 3,100 folded, or one card with a topic picked. Tests: `examMath.test.js` (matchesSearch, Topic Check order), `AssignedExamsTab.test.jsx` and `AssignedExamsAdmin.test.jsx` (fold, topic, address, search, Continue).
- **Deferred minors from the final review:** set titles aren't unique under two concurrent imports; Question `type` accepts any string; `editSlots`/`ItemProof` match a legacy key exactly, not by form; Results item numbers count deleted questions; the "2 MB" text is repeated in `utils/tooLarge.js`.
- **Not verified live:** none of PR 1 on production yet. After deploy: import a small pack and check the one push; open Proofread on Trigonometry - Test; edit a 5-choice item and save.

## 0k. Round of 2026-11-26

Plan: `pasted-content-id-8a6f-help-me-functional-book.md` (owner's machine): ranking fix, deleted assigned-exam sittings, then Mathematics in full module form (Coach G Math 2–11 and Powerline 1–8), then a ranked list of improvements.

- **Rankings (PR 1):** ranked = 20+ server-graded answers, by ability; a negative θ is ranked. `/me` sends `answered` and `needed`. The "you are here" row carries its rank. Not verified live: open Exams › Rankings signed in as the owner after deploy, and check the card and the row agree.
- **Deleted sittings (PR 2):** a try at an assigned exam deleted from Past sittings leaves its tries, best, first score, Taken and the reviewer's results (`sittingsFor` filters `hiddenFromHistory`); Undo (`/sessions/:id/unhide`) restores it. Answers still count. Proven against Postgres only in CI (`assignedExams.dbtest.js`). Not verified live: delete the owner's own test try, check Exams › Assigned and Results, then Undo.
- **Rankings page (PR 3):** `/rankings` with Exams, Overall and This week tabs, a Your standing card, online dots with an Account › Privacy switch, and an Overall score on first tries only. Merged as #428 and checked live by the owner on 2026-12-16 (see 0m).

## 0j. Handover, Assigned exams round of 2026-11-24

The admin builds exams from the question bank; learners take them alone or as a battle. Plan: `help-me-improve-my-sparkling-wilkinson.md` (owner's machine).

- **Shipped:** #361 (model `AssignedExam`, migration `20270112000000`, Admin › Assigned exams builder), #362 (Exams › Assigned, solo sitting via the retake path, finalize tag `config.assignedExamId`, Results with item analysis, class average from 3 takers), and the battle PR (mode `assigned`, ranked, rematch = same exam).
- **Owner's decisions:** unlimited retakes, the reviewer sees each learner's FIRST sitting; keys right after submitting; class average shown; assigned battles are ranked.
- **Not verified live:** none of the three PRs on production yet. Read-only check: Admin › Assigned exams opens, Exams › Assigned shows its empty state. The JSON-path SQL is proven only by `tests/integration/assignedExams.dbtest.js` in CI.
- **Owner actions:** create and publish the first real exam (a production write, so it's yours); have two learners take it, one alone and one in a battle, then open Results.
- **Added 2026-11-25:** the admin can lock an exam (learners see it but can't start it) and give it opening and closing dates. The server enforces both for solo starts and battles; a sitting started before it closes still counts. Times are entered in the admin's device time.
- **Added 2026-11-25 (later):** a push to learners with notifications on when an exam is first published; Today's "New exam" line; Results as CSV. Not sent: when a scheduled exam opens, or when a locked one is unlocked (those need the scheduled-jobs runner). Push delivery itself was not observed.
- **Sizes (2026-11-25):** an assigned exam holds 1 to 300 questions and runs up to 24 hours; battles on one follow it (socket submit takes up to 300 answers).
- **Module packs (2026-12-01):** the route for every remaining module. A cloud session follows `docs/agents/cloud-module-session.md` (the prompt) and `docs/module-packs.md` (the recipe and the done/waiting table), checks with `scripts/check-module-pack.js`, hands a secret gist Raw link over; the owner imports in Admin › Assigned exams › Import pack. Never commit pack or handout content (public repo). Update the table in docs/module-packs.md as modules go live.
- **Modules and untimed practice (2026-12-01):** both lists are subject tabs then module cards (examMath `groupByModule`, `moduleOf` at 70% of items, `Topic.sortOrder` order from the server); learners Start a set as Timed, Practice (untimed, Practice screen, keepOrder) or Battle. Untimed runs never reach the reviewer's results (no ExamSession tag).
- **Numbered order (2026-11-27):** assigned exams keep the builder's order (solo: no shuffle for retake kind 'assigned'; battles created from now on carry `fixedOrder: true`, read by `battleQuestionOrder` in the room and the review). Battles created before keep their shuffled order, so their reviews stay right. The builder moves a question up or down.
- **Subjects and topics (2026-11-25):** both lists filter by Subject and Topic (`SubjectTopicFilters.jsx`); the server adds each exam's `topics` to both lists from one extra read of the bank (id, subject, subtopic of the listed questions), run alongside the sittings query. No migration.
- **Kinds (2026-11-25):** each assigned set is an Exam, Quiz, Problem set or Practice set; the admin's list filters and groups by it, and learners' Exams › Assigned has kind chips and four parts (To take, Taken, Coming up, Locked or closed). Existing sets start as Exams: the owner re-sorts them from More.
- **Known limit:** the device gets the keys when a solo sitting starts (as Practice does), so the first attempt is honest-effort, not proctored.
- **Next ideas, ranked:** classes; a push when a scheduled exam opens (pg_cron job); a teacher spectate screen for a live class battle (`/:id/spectate` exists); CSV export of results; Today nudging toward EE (45% of the board, Math is 55% of answers).

## 0i. Handover, Library round 2 of 2026-11-19

Four PRs, each from `main` except where stacked (merge in order): Quizzes and My files drop zones on top (#346); Formula cards as a formula sheet (#347); lessons in a module format with a contents rail (#348, stacked on #347); the lesson drawing kit and the Electric Circuits 1 pilot (stacked on #348). The plan: `help-me-functional-book.md` in the owner's Claude plans folder.

**Owner's actions**
1. Merge #346, #347, #348 and the kit PR in that order, then look at Library › Formula cards and Library › Lessons › EE › Electric Circuits 1 on a phone: the four pilot subtopics are Voltage and Current Laws, Nodal Analysis, RL and RC Circuits, and Phasors and Impedance.
2. Send the review-center modules in chat, topic by topic or all at once (PDFs or photos). The content round starts when they arrive.
3. Say whether the pilot's depth is right (three examples, figures, a table, two checks per subtopic) before 631 subtopics are written that way.

**Progress (2026-11-20)**: the owner sent Powerline's 29 handouts (`Downloads/Powerline Online Sept. 2026…/Handouts/`, scanned images: read pages with the Read tool, `pdftotext` finds nothing). Electric Circuits 1 (#351, handout 17), Electric Circuits 2 (#352, stacked on #351, handouts 18 and 19), Electromagnetism (#353, handout 20) Electrical Transient Analysis (#354, handout 17) Electronics 1 and 2 (#355, handout 26) and Electrical Machinery 1 (#356, handouts 21 and 23, the transformer half of 23) are done in full. Electrical Machinery 2 (#357, handout 22), Power System Analysis (#358, handout 24) Power System Protection (#359, handouts 23, 24) Distribution Systems and Substation Design (#360, handouts 24, 25), Power Plant Engineering (#364, handout 25), Electrical System and Illumination Design (#366, handout 29), Electrical Apparatus and Devices (#368, handout 23), Instrumentation and Control (#370, handout 28), Feedback Control Systems (#372, handout 28), Industrial Electronics (#373, handout 26), Electronic Communications (#375) and Quantities (EE) are done in full too: every EE topic is now a full module. ESAS has begun: Physics for Engineers (#378, handout 15), Engineering Mechanics (#379, handout 9), Deformable Bodies (#380, handout 10), Fluid Mechanics (#381, handout 11), Basic Thermodynamics (#382, handout 12), Chemistry (#383, handout 14), Material Science (#384, handout 15, part 2), Engineering Economics (#385, handout 13), Computer Programming (#386, handout 16), EE Laws, Codes and Ethics (#387, handout 27, parts II to IV), Electrical Standards and Practices (#388, handout 27 part I), Microprocessors and Logic (#389, handout 16, logic pages), Quantities (ESAS, #390, no handout), OSH (#391, no handout; OSHS rules from handout 27), Environmental Science (#392, handout 14, part 2), Research Methods (#393, no handout) and Technopreneurship (no handout) are done in full: every ESAS topic is now a module. Mathematics has begun: Algebra (Powerline handout 1; the owner also sent the Coach G handouts, Math 2 to 11, in `Downloads/Coach G Math Module/`) Trigonometry (Coach G Math 2, Powerline 2), Plane Geometry, Solid Geometry and Complex Numbers (Coach G Math 3, Powerline 1) Analytic Geometry (Coach G Math 4 and 5, Powerline 3) Calculus 1 (Coach G Math 6, Powerline 4) Calculus 2 (Coach G Math 7 and 8, Powerline 5) Differential Equations (Coach G Math 9, Powerline 6) Advanced Engineering Mathematics (Powerline 7; Coach G Math 3 p. 9) Vector Analysis (Powerline 7 vector pages, Coach G Math 3 p. 8) Probability & Statistics (Coach G Math 10, Powerline 8) Engineering Data Analytics (Coach G Math 10, Powerline 8) Numerical Methods (Coach G Math 11) and Mathematics in the Modern World (no handout) are done in full: every Mathematics topic is now a module, so every lesson in the Library (EE, ESAS and Mathematics) is in full module form. Next, the improvements list in the plan (live phone check, wrong-key bank check, push when an exam opens, figure zoom, "Try 5 like this" and the rest). A plot of shapes (circles, conics, perpendiculars) takes `equal: true` with a y range, so one unit is as long on both axes; the shorter range widens, so give tight ranges. Phasor mid-labels sit 13 px off a steep line, centred: keep them a character or two, and name the sides in the caption. Lesson text has no list styling: write steps as bold-led paragraphs, not a numbered list. A caption names only what its Shapes drawing labels (the cone and frustum say ℓ, the pyramid shows no slant height). Point-mark labels on a rising curve get crossed: leave the label off and say the value in the caption. Circuit points must sit on whole or half grid steps (the kit refuses others). Figure labels: write multi-letter subscripts with braces (`V_{CE}`), and plot against the exponent instead of a log axis when the numbers are huge (tick labels print in full). Besides clipped and overlapping text, also check that no curve runs through a label or the legend (sample each path with getPointAtLength); pass `legend: false` and name the curves in the caption when the top-left corner is busy. Measure figures before shipping: a throwaway page that draws every figure of a lesson, then in the pane compare each <text>'s getBoundingClientRect with its <svg>'s (clipped) and with the others (overlapping); getBBox misses transforms.

**The content round (next)**: one PR per topic, EE first in syllabus order (finish Electric Circuits 1, then Circuits 2, Electromagnetism, Transients, Electronics, Machinery 1 and 2, PSA, Protection, Distribution, Power Plant, SID, Apparatus, Instrumentation, Feedback Control, Industrial Electronics, Electronic Communications, Quantities (EE)), then ESAS, then Mathematics. Each: read the owner's module for coverage, emphasis, figure types and problem styles; write original text; redraw every figure with the kit (never copy one); `body`, figures, `examples` (basic and board), `traps`, `check` for every subtopic; a `<topic>Lesson.test.js` that works every number again; a 375 px look; FEATURES.md and this file.

**Authoring notes**
- Figures: `{ type: 'plot' | 'phasor' | 'circuit' | 'blocks', alt, caption, … }` in a section's `body`; the shapes in `features/lessons/figures/*.jsx` headers. A caption and an alt text are plain words: no `V_R`, no `$`. Labels inside a figure may use `V_R` (drawn as a subscript).
- Don't write "Figure 3.2" in the text: a learner who switches subtopics off sees other numbers. Say "the circuit above".
- Inline math: no number standing straight before a fraction (write ×); the content test enforces it.
- Proof page for looking at a lesson without a server: `ree-tracker/proof.html` + `src/proof-one.jsx` (render TopicLesson in MemoryRouter and AuthContext.Provider, stub `window.fetch` to `[]`); not committed, recreate it.

**Not done / to watch**
- Lesson chunks grow about 3× in the content round (each its own lazy chunk; the service worker precaches them all). Watch the precache size; no chunk should near 5 MiB.
- No tap-to-enlarge on figures yet: a 6-column circuit is readable at 375 px but small.
- No block diagram in a lesson yet (the kit draws one; Feedback Control will be the first).

## 0h. Handover, round of 2026-11-14

The owner asked again for the ideal review app: track, test, assess, analyze; plan, refactor, revise. Live use was measured first (read-only), and the round follows it. Plan file: `help-me-improve-my-toasty-marble.md` on the owner's machine.

**What the numbers said (2026-11-14):** 21 accounts, 11 active in 7 days, 8 new that week. 96% of answers are Practice; the median session is 10 questions. Active learners answered 80 to 100 questions a week and reviewed almost none of their due cards. Mathematics was 55% of answers and is 25% of the board. Notes, mistake causes and formula-card ratings: 0. Exam date set: 2 accounts. 5 mock sittings in 30 days.

| PR | What |
|---|---|
| #275 | Due reviews inside ordinary Practice: a bank-drawn set leads with up to a quarter of the learner's own due reviews (`mixDue.js`), labelled **Due review**; `/api/srs/due` takes `subtopic` and `subtopicId` |
| #276 | A missed plan drill or mock carries over two days (`PLAN_CARRY_DAYS`): Today offers it, the server counts its answers over the same days, and done-by-answering is saved to `completed` |
| #277 | Progress › Overview › **Your journey**: readiness, pass chance and each subject's accuracy over time; the forecast is saved once a Manila day; `GET /api/forecast/history`, `GET /api/analytics/deep/weekly-accuracy` |
| #278 | Every analysis leads somewhere: one link each on Accuracy by subject, Time per question and Confidence levels (`sections/nextSteps.js`) |
| #279 | Mock debrief: against your last sitting of the same format, the two halves of the paper, and a Change column in Past sittings (`features/exams/sittingDelta.js`) |
| #280 | One rule per idea (no behaviour change): `scoreTone`, `weakTopicsOf`, `mondayOf`, the timer on `TIME_SINK_MS`; three endpoints nothing called are removed |
| #283 | Owner's choice: the hourly tagging run saves the AI's unsure picks that name a subtopic (up to 500 a run), and keeps them in To review as **saved, to check**: Confirm keeps one, another subtopic moves it, None fits takes the tag off. Migration `20261122000000_subtopic_suggestion_saved` |
| #284 | Smart drill by subtopic: about half of each drilled topic's items from the learner's weakest tagged subtopic there (below 60% after 3+ answers); Practice says which ("More from Relays, where you have 2 of 9 right.") |
| #285 | The high-yield badge and filter nothing could set are removed from Progress › Syllabus |
| #286 | Fix: unsure picks are saved one subtopic at a time (the first run put 48 subtopics in one transaction, ran past Prisma's 5 s limit and saved none); a failed group shows on App health |
| #287 | Battle lobby presence: a player is connected while any of their sockets is open (a refresh's old socket closing late marked them gone, and a rebuilt lobby marked everyone gone); the app rejoins when listed as away; the host sees who a start would leave out |
| #288 | Owner's request: the host removes a player before the start (asks first; kept out with the code, `Battle.removedIds`, migration `20261123000000_battle_removed_ids`); "3 of 4 online" with those here listed first; Invite opens the share sheet; refusals in the room are shown |
| #289 | Questions to check (Admin › Question bank › Fix): an explanation that works out another option than the key, learners who mostly chose one, duplicate options; Make C the key (regrades), Key is right, Edit, Remove. Migration `20261124000000_question_check` |
| #290 | Library round PR 1 (plan: `help-me-improve-my-bubbly-toucan.md`): **Lessons** tab first (Subject → Topic → page with Contents, a section per subtopic, its cards, Practise, Mark as read; lessons are code in `features/lessons/content/`); Formula cards headed by syllabus subtopic with On this page; rewrites of live cards wait in Review (`ReferenceCardRevision`). Migration `20261125000000_card_subtopic_revisions` |
| #292 | Library round, PR 4: Units and tools gets **On this page** jump lists (Units groups, Tools under three headers) and a **Shapes** view: plane figures and solids drawn and named, with LaTeX formulas and a calculator for each that shows the numbers put in (`features/conversion/shapes/`, lazy) |
| #293 | Algebra in full: the lesson (16 subtopics), its 106 cards filed under them, and in Review 16 rewrites, 2 retirements and 41 new cards (`scripts/data/cards/mathematics/algebra.js` → `scripts/cardsByTopic.js` → migration `20261126000000_cards_algebra`); every formula checked with numbers |
| #293 | Trigonometry in full: the lesson (12 subtopics), its 9 cards filed, and in Review 7 rewrites and 64 new cards (migration `20261127000000_cards_trigonometry`); identities and laws checked with numbers |
| #293 | Library tabs in the owner's order (Handouts, My files, Quizzes, Lessons, Formula cards, Units and tools, Notebook, Bookmarks; Handouts opens first; "Imported quizzes" → "Quizzes"), and a Lessons UI pass: subject icons and lessons-written bars, read progress on topics and in Contents, cards folded, key ideas and traps with icons, a reading measure, Contents links and previous/next topic |
| #294 | Questions to check, settling many: a Show filter by kind, ticks and Tick all, then Use the explanation's answer / Keep as is / Remove for the ticked ones (`POST /key-checks/resolve-bulk`); duplicates compared strictly (case, brackets and operators count), naming the two options, with **They differ**. Owner: press Check the bank once after deploy to close the false duplicates |
| #295 | Plane and Solid Geometry in full: both lessons (11 subtopics each) with Shapes drawings in the sections; Plane's π filed and 53 new cards, Solid's 10 cards filed and 36 new, 2 rewrites, all in Review (migrations `20261128000000_cards_plane_geometry`, `20261129000000_cards_solid_geometry`); every formula checked against built figures. Owner: Approve all in Admin › Formula cards › Review |
| #296 | Several topics at once: Practice's builder, a custom mock (and its printed paper) and a custom battle take any set of a subject's topics, picked as chips (`TopicPicker`); drawn evenly across them on the server (`?topics=` repeated, `"subtopic" = ANY(...)`), kept in a battle's config for rematches |
| #297 | Analytic Geometry in full: the lesson (11 subtopics) with new parabola, ellipse and hyperbola drawings; its 4 cards filed, 2 rewrites and 54 new cards in Review (migration `20261130000000_cards_analytic_geometry`); every formula checked from the definitions. Owner: Approve all in Admin › Formula cards › Review |
| #298 | Topics as a dropdown checklist in Practice, the custom mock and Host a battle: a select-like field with the pick summarised ("Algebra, Trigonometry and 1 more · 2 of 15") opening an inline checklist (44 px rows, two columns read downward, All topics, Clear, Done; Escape closes only it) |
| #299 | Calculus 1 in full: the lesson (13 subtopics); its 4 cards filed, 2 rewrites and 51 new cards in Review (migration `20261201000000_cards_calculus_1`); every rule checked against numerical derivatives and limits. Owner: Approve all in Admin › Formula cards › Review |
| #300 | Calculus 2 in full: the lesson (13 subtopics) with drawings; 9 of its 12 cards filed (3 series cards stay unfiled), 3 rewrites and 51 new cards in Review (migration `20261202000000_cards_calculus_2`); every formula checked by numerical integration. Owner: Approve all in Admin › Formula cards › Review |
| #301 | Complex Numbers in full: the lesson (11 subtopics, in j); its 5 cards filed, 32 new cards in Review (migration `20261203000000_cards_complex_numbers`); every formula checked with complex arithmetic done from scratch. Owner: Approve all in Admin › Formula cards › Review |
| #302 | Differential Equations in full: the lesson (14 subtopics); its 6 cards filed, 3 rewrites and 36 new cards in Review (migration `20261204000000_cards_differential_equations`); every solution checked in its equation or against Runge-Kutta. Owner: Approve all in Admin › Formula cards › Review |
| #303 | Advanced Engineering Mathematics in full: the lesson (12 subtopics); its 4 cards filed, Calculus 2's 3 series cards moved under Power Series (new `move` in `cardsByTopic.js`), 43 new cards in Review (migration `20261205000000_cards_advanced_engineering_mathematics`). Owner: Approve all in Admin › Formula cards › Review |
| #304 | Vector Analysis in full: the lesson (14 subtopics); its 6 cards filed, 4 rewrites and 35 new cards in Review (migration `20261206000000_cards_vector_analysis`); every card formula across all topics now KaTeX-checked. Owner: Approve all in Admin › Formula cards › Review |
| #305 | Formula cards Accept all at any size: chunks of 100 with a running count; the server approves each chunk in one transaction. Used on 2026-11-17 to approve the 495 waiting cards (all checked against the tested data first) and the 4 Vector Analysis rewrites |
| #306 | Numerical Methods & Analysis in full: the lesson (12 subtopics); its 6 cards filed, 2 rewrites and 54 new cards in Review (migration `20261207000000_cards_numerical_methods`). Owner: Approve all in Admin › Formula cards › Review |
| #307 | Handouts the admin can hide from learners instead of deleting (a hidden folder hides all inside it, quiz files too); learners' lists and downloads leave them out; Admin › Handouts marks them, Hide/Show per tile and for a selection, Hide instead on delete, View as a learner (migration `20261208000000_handout_hidden`) |
| #308 | Probability & Statistics in full: the lesson (12 subtopics); its 13 cards filed, 3 rewrites and 52 new cards in Review (migration `20261209000000_cards_probability_statistics`). Owner: Approve all in Admin › Formula cards › Review |
| #309 | Engineering Data Analytics in full: the lesson (12 subtopics); the topic had no cards, and 62 new cards wait in Review (migration `20261210000000_cards_engineering_data_analytics`). Owner: Approve all in Admin › Formula cards › Review |
| #310 | Math in the Modern World in full: the lesson (11 subtopics); the topic had no cards, and 59 new cards wait in Review (migration `20261211000000_cards_math_modern_world`). **Mathematics complete: all 15 topics have lessons and filed cards.** Next: ESAS, in syllabus order. Owner: Approve all in Admin › Formula cards › Review |
| #311 | ESAS begins with Physics for Engineers (the base the other ESAS sciences build on; the stored topic order is alphabetical): the lesson (16 subtopics); its 12 cards filed, 1 rewrite and 95 new cards with SI units in Review (migration `20261212000000_cards_physics_for_engineers`). Planned ESAS order: Physics, Engineering Mechanics, Deformable Bodies, Fluid Mechanics, Thermodynamics, Chemistry, Material Science, Engineering Economics, then the rest. Owner: Approve all in Admin › Formula cards › Review |
| #312 | Engineering Mechanics in full: the lesson (14 subtopics, statics and dynamics); its 13 cards filed, 1 rewrite and 50 new cards with SI units in Review (migration `20261213000000_cards_engineering_mechanics`). Next: Fundamentals of Deformable Bodies. Owner: Approve all in Admin › Formula cards › Review |
| #313 | Fundamentals of Deformable Bodies in full: the lesson (12 subtopics); its 12 cards filed and 43 new cards with SI units in Review (migration `20261214000000_cards_deformable_bodies`). Next: Fluid Mechanics. Owner: Approve all in Admin › Formula cards › Review |
| #314 | Fluid Mechanics in full: the lesson (13 subtopics); its 9 cards filed, 1 rewrite and 54 new cards with SI units in Review (migration `20261215000000_cards_fluid_mechanics`). Next: Basic Thermodynamics. Owner: Approve all in Admin › Formula cards › Review |
| #315 | Fair topic mix (learners' report): Practice's due reviews now count inside each picked topic's equal share, so Algebra + Complex Numbers + Trigonometry is 7/7/6, not about 10/5/5; the topic picker states the share |
| #316 | Basic Thermodynamics in full: the lesson (10 subtopics); its 7 cards filed and 43 new cards with SI units in Review (migration `20261216000000_cards_basic_thermodynamics`). Owner: Approve all in Admin › Formula cards › Review |
| #317 | Chemistry for Engineers in full: the lesson (14 subtopics); its 9 cards filed and 54 new cards with SI units in Review (migration `20261217000000_cards_chemistry_for_engineers`). Owner: Approve all in Admin › Formula cards › Review |
| #318 | Material Science in full: the lesson (14 subtopics); the topic had no cards, so 58 new cards with SI units go to Review (migration `20261218000000_cards_material_science`). Owner: Approve all in Admin › Formula cards › Review |
| #319 | Handout links of any kind (owner's request): websites open in the browser, Drive folders list their files in the app with Open in Google Drive, Google Docs/Slides/Sheets preview, YouTube shorts and playlists play; links validated as http(s) on the server |
| #320 | Engineering Economics in full: the lesson (14 subtopics); its 5 cards filed and 42 new cards in Review (migration `20261219000000_cards_engineering_economics`). Owner: Approve all in Admin › Formula cards › Review |
| #321 | Computer Programming and Microprocessor Systems and Logic Circuits in full: two lessons (11 + 14 subtopics); neither had cards, so 13 + 33 new cards go to Review. Owner: Approve all in Admin › Formula cards › Review |
| #322 | Electrical Standards & Practices and Quantities/units/constants in full: two lessons (14 + 8 subtopics); neither had cards, so 23 + 16 new cards go to Review. Owner: Approve all in Admin › Formula cards › Review |
| #323 | Basic Occupational Safety & Health and EE Laws, Codes & Professional Ethics in full: two lessons (11 + 11 subtopics); 16 + 4 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #324 | Environmental Science & Engineering and Research Methods in full: two lessons (10 + 11 subtopics); 16 + 11 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #325 | Technopreneurship & Project Management in full, completing ESAS (17 of 17 topics with lessons): 14 subtopics; 15 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #326 | EE begins: Electric Circuits 1 in full: the lesson (15 subtopics); its 11 cards filed, 3 moved in from Circuits 2, 23 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #327 | Electric Circuits 2 in full: the lesson (13 subtopics); its 10 cards filed, 2 moved in from Power System Analysis, 20 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #328 | Electromagnetism in full: the lesson (15 subtopics); its 15 cards filed, 28 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #329 | Electrical Transient Analysis in full: the lesson (11 subtopics); its 8 cards filed, 30 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #330 | Electronics 1 and 2 in full: the lesson (12 subtopics); its 9 cards filed, 44 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #331 | Formula cards fast on phones: cards shown from the device first, KaTeX from a shared cache, cards and sheet rows typeset as they near the screen, backs built on first flip; one result per line, fitted to the width |
| #332 | Electrical Machinery 1 in full: the lesson (14 subtopics); its 12 cards filed, 36 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #333 | Electrical Machinery 2 in full: the lesson (12 subtopics); its 9 cards filed, 34 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #334 | Power System Analysis in full: the lesson (16 subtopics); its 9 cards filed, 45 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #335 | Power System Protection in full: the lesson (15 subtopics); 40 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #336 | Distribution Systems & Substation Design in full: the lesson (12 subtopics); 3 cards moved in, 29 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #337 | Power Plant Engineering in full: the lesson (12 subtopics); 35 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #338 | Electrical System & Illumination Design in full: the lesson (15 subtopics); its 4 cards filed, 27 new cards in Review. Owner: Approve all in Admin › Formula cards › Review |
| #339 | Electrical Apparatus & Devices in full: the lesson (11 subtopics); 23 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #340 | Instrumentation & Control in full: the lesson (13 subtopics); 36 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #342 | Feedback Control Systems in full: the lesson (14 subtopics); 35 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #343 | Industrial Electronics in full: the lesson (12 subtopics); 51 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| #344 | Fundamentals of Electronic Communications in full: the lesson (14 subtopics); 54 new cards in Review (the topic had none). Owner: Approve all in Admin › Formula cards › Review |
| this PR | Quantities/units/constants (EE) in full: the lesson (9 subtopics); 30 new cards in Review (the topic had none). The Library round is complete: all 50 syllabus topics have a lesson. Owner: Approve all in Admin › Formula cards › Review |

**Your actions:**
- **Formula cards Accept all (2026-11-17):** with 460 cards waiting, Accept all failed outright (the server takes at most 200 ids a request) and approved them one round trip at a time. It now sends the queue in chunks of 100, shows "Approved 200 of 460" as it goes, and the server approves each chunk in one transaction. All 460 waiting cards were first checked against the tested data files: same content, subtopic and group, every formula rendering. Once this deploys, one press of Accept all approves them.
- **After the Algebra PR deploys:** Admin › Formula cards › Review: read the rewrites (before and after) and the 41 new Algebra cards, then Approve all, or one by one. Then tell me if the Algebra lesson should go deeper or shorter: it sets the pattern for every topic after it.
0. **After the Questions to check PR deploys:** Admin › Question bank › Fix › **Check the bank**, then settle what it lists. Read by hand on 2026-11-16, it should list at least two wrong EE keys: `958feb65…` (two coils, k = 0.4: 0.953 H, not 0.853 H) and `52aac798…` (series aiding, 3.2 J at 2 A: M = 0.3 H, not 0.1 H); also look at `3ef20049…` (its explanation says 8 km, the key 5 km). For each one that's right, make the explanation's option the key.
1. **Check the saved subtopic picks when you like:** Admin › Question bank › Subtopics › To review. The first run after #283 saved none (one transaction for 48 subtopics ran past Prisma's 5 s limit); after the per-subtopic fix deploys, the next few hourly runs save the pile (1,016 named picks on 2026-11-14; a hand check of 20 found about 17 right). Learners can study them at once; groups read "saved, to check" until you confirm or fix them. Only questions the AI couldn't place wait untagged.
2. **Look at Progress › Overview** a day or two after #277 deploys: Pass chance gets its first point on the first visit and its trend the day after.
3. **Ask two or three of the new learners** what they open first and where they stop. The usage numbers say what happens, not why.
4. Still owed from earlier rounds: a real phone check, filing the 13 quiz files, copying the history archive to Drive.

**Decisions:**
- A quarter of each bank-drawn Practice set is due reviews (5 of 20, 3 of 10). Not mixed into flashcards (self-graded), adaptive sets, drills, AI or bookmark sets.
- A missed drill or mock carries two days, then drops. Review and cards tasks stay same-day, because they count every answer of the day.
- No new study tools this round: the unused ones get no more surface until Practice carries reviews.
- A stored `PlannerTask.completed` was written only by a manual tick before #276, so plan-completion figures from before 2026-11-14 undercount.

**Not verified:**
- Any of this round's PRs signed in on production. Each has unit tests; CI's signed-in E2E passed on #275 to #278.
- The Your journey card in a browser (it needs a signed-in session against a server with the new routes).
- Whether reviews now get done: a week after #275 deploys, re-run the usage query. The overdue share for active accounts was about 90%.

**Next, in order of value:**
1. Check the review numbers after a week, then decide whether a quarter is the right share.
2. Per-subtopic mastery in the forecast (Smart drill by subtopic shipped 2026-11-15). Wait until the saved picks are mostly checked: the forecast moves every learner's numbers.
3. One-tap board dates for the exam date (2 of 21 accounts set one): needs the official PRC dates.
4. Ability with a recency weight, and mocks as forecast evidence: its own round, with before-and-after figures, since it moves every learner's numbers.
5. Split the three largest files, one per PR: `useSimulatorEngine.js` (992 lines), `store/useStore.js` (916), `services/battleLifecycle.js` (913).
6. ~~The dormant high-yield badge and filter in `SyllabusTab.jsx`~~: removed 2026-11-15 (client only; `Topic.highYield` stays in the database, unused).

## 0g. Handover, learner-loop round of 2026-11-11

The owner asked for the next round after the optimization one: help learners track, test, assess and analyze, and fix what was found on the way. Usage measured first (read-only): 95% of answers are Practice, the tools around it go unused, reviews piled up (303 of 646 cards overdue), sessions ended at a dead end, and no question was tagged with a subtopic. Plan file: `help-me-improve-my-bubbly-toucan.md` on the owner's machine. Then, near the 5 GB egress limit, a second egress pass.

| PR | What |
|---|---|
| #247 | A review pile that drains: at most 30 reviews a day (`DAILY_REVIEW_CAP`), the rest "later"; a card answered right after waiting over a day gets 3 days, not 1; `SRSCard.createdAt` |
| #248 | After a session, a next step: no pass-mark verdict on review sessions or under 10 questions; Drill a topic only after 2 misses; Back to Today, Open mistakes, Next loop |
| #249 | Honest confidence: a blank is `UNRATED`, left out of calibration and the matrix (it was MED); the client omits the field so either server version accepts it |
| #250 | Today tells the truth: the date card for anyone without a date, "made a plan" means any plan task, the fifth readiness term, the forecast's weights, one spelling ("Math" rows became "Mathematics", migration) |
| #251 | Tag questions by subtopic (Admin › Question bank › Subtopics): `Question.subtopicId`, the in-app AI's `classify` task saves sure picks and queues the rest for review, or another AI by copy and paste |
| #252 | Egress: Answer positions reads only the ~150 suspect rows Postgres flags (it read all 16,910, about 16 MB a press); Practice's focus is drawn by the server |
| #253 | Study by subtopic: Practice, a custom mock and Host a battle offer the topic's subtopics with 10+ tagged questions; Progress › Syllabus shows each one's count and your accuracy, with Drill |
| #254 | Learners' reports reach the admin: Admin › Question bank › Reports (65 reports on 64 questions had never been seen; a report only surfaced at three reporters); `/flagged` and `/quarantine` made admin only (they sent answer keys); lobbies nobody starts in a day are removed (the 13 Oct one went on deploy) |
| #255 | Room in the boot download: 99.7% → 97.8% (Capacitor core and the sync-issues panel load on demand) |
| #256 | Learners hear back: Account › Your reports shows each report's outcome; an admin can add a note when closing one |
| #257 | Today says when one of your reports was answered, linking to Your reports (no extra request: it rides on the dashboard read) |
| #258 | Study plan: two topics a day when topics outnumber days (all 50 topics in six weeks), subjects switched off really left out, re-plan keeps done work, and the card shows the plan's status and when to re-plan |
| #259 | Host a battle: Question order (shuffled for each player, or the same for everyone), the time limit's pace, and the lobby shows the topic and the order |
| #260 | Getting started: 10 questions in one tap first, the exam date and the plan in one save on the card, the placement test last and optional (8 of 20 accounts never answered; 2 set a date; none made a plan) |
| #261 | Reminders in a browser: Web Push through Firebase (no learner had ever had a reminder); Admin › App health › Push reminders switch; a push lives six hours |
| #262 | Honest topic mastery: from recent accuracy through BKT's answer model (classic BKT drifted to 1.0 above ~57% right: 57 of 184 rows, so plans, drills and weak topics ranked by days since practice); a migration recomputes every row on deploy; a plan's mocks rotate only its subjects |
| #263 | Subtopic tagging in the background: a switch, the server tags ~150 questions an hour from the hourly workflow, unsure picks kept on the server for review (0 of 17,185 were tagged) |
| #264 | Turning the browser reminder on: wakes the server, waits 60 s for it, retries each step once, says which step failed and logs the real error to App health; a double tap no longer registers twice |
| #265 | Scheduled jobs on time: GitHub ran the hourly reminders workflow about every 8 hours; `docs/ops/scheduled-jobs.sql` moves reminders and tagging to Supabase pg_cron (the owner runs it once with the secret) |
| #266 | Boot download 98.0% → 96.4%: Firebase sign-in without the unused popup/redirect code (`initializeAuth`, same persistence) |
| #267 | Admin › App health › Scheduled jobs: each job's last run, what it did, On time / Late / Failed (`JobRun`) |
| #268 | Reminder sign-up on a phone that can't reach Google's push service: steps on screen (Private DNS, VPN, Play services, battery), a kept subscription dropped before the retry, the phone's details in App health |
| #269 | UI/UX round 2026-11-13, PR 1: the Scratchpad keeps your work per question, docks beside the question on wide or sideways screens, Undo/Clear/Eraser; the installed app turns with the device (plan: help-me-improve-my-bubbly-toucan.md, 5 PRs) |
| #270 | UI/UX round PR 2: the subtopic review pile in groups (Tag N / None fits for N), near names plural-tolerant; the near-name commit left off #267 included |
| #271 | UI/UX round PR 3: Session complete has Done in the header and pinned on phones, one primary next step; the confidence row asks instead of a red toast; More sheet for the question's tools; empty results stay on setup with Quick 20; Question N of M |
| #272 | UI/UX round PR 4: Today's Start shows as soon as the loop leads (wait 3.5 s → 1.5 s otherwise); readiness breakdown folded; Also today rows with light actions |
| #273 | UI/UX round PR 5: Progress reads as a path: each topic's mastery in answers and its distance to 70%; Building not Novice; plain confidence labels; ability as one percent (no θ); Practise the leverage subject |
| #274 | Practice header: scratchpad and report always visible; calculator and note in the More sheet (owner's request) |

**Your actions:**
1. **Scheduled jobs on time** (#265): done by the owner 2026-11-12 (`send-reminders`, `subtopic-tags` in `cron.job`, the secret in Vault). Admin › App health › Scheduled jobs shows each run (#267).
1. **Turn reminders on** (#261): the key is in Vercel and in the live build (checked 2026-11-12). Left: Admin › App health › Push reminders › On, then try it yourself in Account › Notifications. Re-make your study plan too (#262 changed the mastery it ranks by).
1. **Read the learners' reports** (#254, #256): Admin › Question bank › Reports (65 open). Edit, No problem, or Remove each; a short note tells the learners what you did.
1. **Tag the bank** (#251, #263): Admin › Question bank › Subtopics › In the background › **On**. The server tags about 150 questions an hour, 6 AM to 11 PM, so the bank takes about a week. Work through To review when you like. Nothing appears for learners until a subtopic has 10 tagged questions.
2. **Copy the history archive to Drive**: `C:\Users\g16\Documents\ree-history\history-2026-11-11.jsonl.gz` and its `.json` manifest (the trim and VACUUM FULL are done: 156 MB to 92 MB).
3. **Watch Supabase › Usage › Egress** for a few days. This cycle's total won't go down, only the daily bars. Measured on 2026-11-11 evening: about 3 MB of rows in 30 minutes of use.
4. Still owed: a real phone check, filing the 13 quiz files.

**Decisions:**
- Review cap 30 a day, overdue-correct gets 3 days (owner's choice: cap and spread).
- AI tags: sure picks with a listed name save at once; the rest wait for the admin (owner's choice).
- A blank confidence is `UNRATED` (owner's choice). The SRS schedules it as MED did.
- Every SQL filter that decides what the audit reads is exact or looser than its JS rule, never stricter; `tests/integration/optionAudit.dbtest.js` holds the two equal.
- A preset clears a subtopic pick, because presets merge into Practice's saved form.

**Not verified:**
- #262 on production: after Render's build, `select count(*) filter (where "pMastery" >= 0.999), count(*) from "UserTopicPerformance"` should show a handful (topics really answered 90%+ lately), not 57; then re-make a study plan (Progress › Study plan) to use the new numbers.
- A live AI tagging run (needs the deploy and the providers).
- The new screens signed in on production; each has unit tests and CI's signed-in E2E opens Admin › Question bank › Subtopics.
- The egress drop over days: compare `pg_stat_statements` rows for the audit query (`calls` was 186 on 2026-11-11 14:10 UTC; each press now returns about 150 rows, not 16,910).

**Next, in order of value:**
1. Run the tagging, then check a Practice set on one subtopic draws only from it.
2. Smart drill by subtopic (not done: Practice covers a subtopic drill), and per-subtopic mastery in the forecast.
3. The boot download is at 97.8% of 700 kB (about 15 kB of room). Next candidates: Tailwind's colour fallbacks, the theme blocks (only without a colour flash), Login.

## 0f. Handover, optimization round of 2026-11-10/11

The owner asked for a performance and debugging pass, a first-run tour, a topic for hosted battles, and a simpler Admin › Formula cards. Measured the live database first (read-only); the plan file is `help-me-improve-my-bubbly-toucan.md` on the owner's machine.

| PR | What |
|---|---|
| #241 | Egress: Answer positions stopped re-reading the whole bank (183 reads, about 3 GB of the 5 GB monthly egress); Today reads only the 25 it shows; Practice and mocks ask for a pool sized to the session (`poolLimit`); two server caches fixed |
| #242 | Host a battle: a Topic for the custom mock (the server already drew by one topic) |
| #243 | Admin › Formula cards in four sections: Review, Cards (by subject and syllabus topic, Needs fixing, Retired), Add, Sources |
| #244 | Getting started: Today's checklist (placement, exam date, plan, first set), a skip kept on the account (`User.tourDoneAt`); settings drop the 30 s dashboard cache |
| #245 | Frontend: one kept read of the card deck, search 30 at a time, the PDF viewer leak, the offline pack's summary |
| #246 | The question-history archive script, and this handover |

**Your actions:**
1. **Archive, then trim, the history** (#246). **Done 2026-11-11** with the owner's permission (archive in Documents/ree-history; database 156 MB to 92 MB). On your computer, in `ree-tracker-backend`, put the database URL in `.env` as `DATABASE_URL` (Supabase › Connect › Session pooler; `.env` is git-ignored), then:
   - `npm run history:archive` shows the counts (expect about 28,500 versions and 14,000 review copies) and writes nothing;
   - `npm run history:archive -- --archive=history-2026-11.jsonl.gz` writes the archive and `history-2026-11.jsonl.gz.json`. It reads about 50 MB from Supabase (1% of the monthly egress);
   - copy both files somewhere safe (Drive, or a private Supabase Storage bucket);
   - `npm run history:archive -- --delete --archive=history-2026-11.jsonl.gz --confirm=TRIM`;
   - in Supabase › SQL editor: `VACUUM FULL "QuestionVersion", "QuestionPendingReview";` (or ask the next session to run it). Expect the database near 100 MB.
2. **Check Today on your account.** Getting started shows once for everyone not set up, you included. Skip ends it on every device.
3. **Try Admin › Formula cards › Cards** signed in, and **Host a battle** on one topic.
4. Still owed from earlier rounds: a real phone check, filing the 13 quiz files.

**Decisions:**
- Database egress is the free tier's real limit, not CPU or query time (no query averages over 0.75 s). Measure rows x 1.2 KB before adding a list read.
- The API is already Brotli-compressed at Render's edge: no `compression` package.
- History trims keep every `EXTERNAL_FIX` version (grading reads them) and each question's two newest versions.
- Getting started stays inline (nothing covers the page), so the signed-in E2E wait on "Up next" is unaffected.

**Not verified:**
- #241 to #245 signed in on production. Each has unit tests, and #243 and #244 were rendered in real Chromium with fixtures and axe.
- The egress saving: re-read `calls` and `rows` in `pg_stat_statements` a few days after #241 deployed. The baseline is in the egress-round memory note; Supabase's daily egress bars should show it too.
- #244's migration on production (`20261112000000_user_tour_done`): check `_prisma_migrations` after Render's next build.

**Next, in order of value:**
1. Subtopic tagging for questions, then drills and battles by subtopic (the finer third level, `SyllabusSubtopic`).
2. Expire battle lobbies that never start; per-row stored verdicts for Answer positions if it's run often.
3. The boot download is at 99.6% of 700 kB (about 3 KB left): the next eager feature needs room first (Login page, or the stylesheet's theme blocks).
4. A blank confidence recorded as MED (`useSimulatorEngine.js`), which skews calibration.

## 0e. Handover, round of 2026-11-10

The owner's eight-PR plan (exam frame, formula cards, file organizer, Units and tools, App health), finished: all eight merged with every check green and deployed to production by 2026-11-10 (#239 at `f12b906`). Plan file: `help-me-improve-my-floofy-turing.md`, kept on the owner's machine.

| PR | What |
|---|---|
| #232 | App health: `auth/id-token-expired` logs at warn (it fired once ever; the app already retries a 401), and the page-hide keepalive gained the account guard the normal flush has, so account A's queued answers can't post under B |
| #233 | Exam frame: Submit beside the clock, Next becomes **Review and submit** on the last item, nothing ends an exam in one tap; tighter option rows; `srs` out of the boot download |
| #234 | Formula cards: one layout (`CardBody.jsx`) for card and print sheet, real recall (`ask`), ratings whose intervals differ, no raw LaTeX on the print sheet |
| #235 | Card content: one standard on every way in, the 67 live cards rewritten, new cards for the empty topics (all accepted live, 172 now) |
| #236 | Formula drills: Recall, Choose and Match (`features/reference/drill/`). Only a new, due or Again rating moves a schedule |
| #237 | Units and tools: tabs Units, Tools, Prefixes, Calculator; every quantity and tool an icon tile (`unitTiles.js`); Common conversions removed |
| #238 | Quiz files in the handouts folder tree (`QuizFile.folderId`), a Move sheet with multi-select instead of Cut and Paste, number-aware remembered sort, kind icons |
| #239 | My files folders on the device, carried in backups, and this handover |

**Your actions:**
1. **File the 13 quiz files** in Admin › Handouts: **Select**, tick them, **Move…**. All 13 are at the top level (checked in the database 2026-11-10, after #238's migration applied at 07:11 UTC).
2. **Skim the new EE cards.** You accepted all of them within minutes, so their formulas have had only my check against published sources.
3. **Dismiss the old token row** in Admin › App health, if it's still there. New ones won't appear.
4. **Try it on a real phone:** Submit beside the clock, the Units tile grid, the Move sheet, My files folders. Every screen here was proven in real Chromium builds at 320 to 768 px with axe, never on a device.

**Decisions:**
- Submit sits in both places, doing different jobs. Both open the review dialog.
- Recall is written on paper or the scratchpad and self-graded; typed-formula grading was skipped on purpose.
- Choose and Match save only Again on a miss: recognizing isn't recalling. Drills never touch the rating, readiness or streak.
- One folder tree for handouts and quiz files. A folder delete moves quiz files to the top level (FK sets null) but deletes handouts, as before.
- My files folders live on the device only (ADR-003), and deleting one never deletes a file.

**Not verified:**
- A real phone or tablet (still owed from earlier rounds too).
- #233 to #239 signed in on production. Checked instead: read-only database queries (#238's migration applied, 13 quiz files at the top level), each PR's real-Chromium proof with stubs, and CI's signed-in E2E against a real server and Postgres.

**Next, in order of value:**
1. Subtopic tagging for questions, then drills and counts by subtopic.
2. A "convert this" drill, and worked problems under each tool.
3. Thermo, fluids and mechanics calculators, and a complex-number mode (`UNITS_AND_TOOLS.md`).
4. Folders for imported quizzes and Your links; multi-select in My files (it has single Move only).
5. A blank confidence is recorded as MED (`useSimulatorEngine.js`), which skews calibration: record it as unrated.
6. The multi-device first-answer undercount, API compression, cold-start messaging.
7. `TodayPanel` still uses React's own `lazy`, not `lazyWithRetry`.

**Working notes:** the boot download is at 99.4% of 700 kB, so everything new loads lazily, and Tailwind classes from lazy code still land in the eager stylesheet. A full local frontend run sometimes times out a lazy-loading test under load; rerun it alone before believing it.

**Starting the next round:** check the owner actions above first (a read-only count of `QuizFile` rows with a `folderId` shows whether the quiz files were filed), ask what the phone check turned up, then plan from Next. Work one PR at a time from a fresh `origin/main`, run `npm ci` in a new worktree, and write production data only with the owner's approval of that change.

## 0d. Handover, round of 2026-11-04

The owner's ten-PR plan, finished: one exam frame across every session, imported and shared quizzes, unit conversion, files on the device, backup, and offline proven with the network cut. Two fixes followed, for problems found while checking it live.

| PR | What |
|---|---|
| #218 | Mouse drag on the jump strips, and nine exam bugs |
| #219 | One session frame (`SessionBar`, `SessionActions`, `useItemFocus`) for Practice, Mock, Battles, Gauntlet and Placement |
| #220 | One results card with next steps, resuming runs, reporting with a reason |
| #221 | Imported quizzes kept on the device, in Practice and Exam modes (`services/deviceStore.js`, ADR-003) |
| #222 | Shared quiz files: Admin uploads, learners download (`QuizFile`, in Postgres) |
| #223, #224 | Units and tools, ESAS first (`@ree/shared/units`, 46 quantities, 291 units), with how each conversion works |
| #225 | My files, saving handouts offline through Drive's API, a storage meter, a real PDF viewer |
| #226 | Backup and restore (`.reebak`), `GET /api/user/export`, account deletion that clears everything |
| #227 | Offline gaps closed, and `zz-offline.spec.ts`, a real service worker with the network cut, in airplane mode and on Wi-Fi with no internet |
| #228 | Battles draw choice, direct rematch invites, two-day board, first-run tour, notes with their cards, rendered heading and contrast sweep |
| #229 | A screen's code that fails to download recovers by itself (`services/chunkRecovery.js`), and the host stops letting browsers keep a 404 for a day |
| #230 | Delete all analytics reaches every device (`User.analyticsResetAt`), the screen says what stays, the notification prompt leaves the first download, and this handover |
| #231 | Delete all analytics also clears due reviews and mistake tags, as the owner decided |

**Your actions:**
1. **Press Delete all analytics once more, after #231 deploys.** It clears the 38 review cards still on your account, all of them due. You have 0 answers on the server, checked in the database on 2026-11-05, so nothing else is left to lose.
2. **Check a real phone and tablet.** See Not verified below.
3. **Set the shared quizzes' subjects** whenever you like, in Admin › Handouts › Quiz files. All 13 are General.

**Decisions:**
- **Files stay on the device, records stay synced.** "Total device isolation" was rejected: Battles, rankings and calibration need other users, ranked scores rest on server re-grading, and phone and tablet have to agree. See `docs/decisions/ADR-003`.
- Sign in once, then offline. No guest mode.
- Timed exams get the scratchpad only. Practice gets scratchpad, converter and calculator.
- Imported quiz scores never count toward ratings, readiness or streaks, since their keys aren't vetted.
- **Quiz files' subjects are the admin's to set.** All 13 are General for now, and that's the owner's call.
- Restore never overwrites, and never brings back graded answers.
- The exam date is the first of two days in a row, as in PRC's 2026 schedules. No subject is tied to either day, because PRC changed the order in September 2026.

**Verified live:**
- The owner saved a real 15.4 MB, 1,056-page handout, and it draws. The owner uploaded 13 quizzes, and one ran in Practice.
- The owner tried backup and restore: "seems fine".
- In a fresh Chromium the service worker precaches all 275 files, and the app boots offline.
- A Large question pack downloaded from the real server: 6,000 questions, 8.8 MB, 15 seconds.
- On `1a52c02` (after #229), in the owner's pane and read-only: Today, Library, Rankings and Notebook open with no error card, Exams › Battles offers Host a battle, and `GET /api/battles/me/invites` answers 200. Status pills and the "You" badge render with the new tint, and the exam date's hint reads as it should.
- On the same build, in a fresh Chromium: 273 files precached, none of them wrong, and the app boots with the network cut, with Library importing.
- On `97e3453` (after #230), after the owner pressed delete: `User.analyticsResetAt` is set and the migration ran. In the pane, where the old numbers had stayed, Today shows 0/50 with no streak, the saved copy holds 0 answers, and the first-run tour appears.
- The owner's browser recovered from the Library failure.
- Assets carry `max-age=0`, 404s included. Rechecking an unchanged file is a 304 with no body, in about 0.15 s.

**Not verified:**
- **What first failed in the owner's browser** when Library wouldn't load, right after #228 deployed. It recovered, and the site was healthy. If it comes back, Admin › App health shows a case that survived recovery; before reloading, check that browser's Network tab for the file's status.
- **A real phone or tablet,** above all the sticky session bars, pinch zoom in the PDF viewer, airplane mode, and storage and downloads on iOS.
- **The JBIG2 decoder** has never run on a real file. JPEG 2000 has.
- **A real rematch invite** between two accounts on production. It's covered by route and component tests and a stubbed browser check, but nothing has played two people through it.
- **A battle drawn by Board's counts** on the real bank, for the same reason. The picking is the mock's own code, tested on the server with stubbed rows.
- **A restore on an account with real data** beyond the owner's own try. It adds only what's missing.
- **The two-day countdown on production,** which only shows on those days. It was checked with a stubbed date and by tests.
- **Answers queued on a device when another device deletes analytics.** They're still sent when it reconnects, so a few can reappear on the server. Left as is: they're real answers, and it's rare.

**Next, in order:**
1. **Features:** tag questions by subtopic with AI help and review, then subtopic counts, drills and ticks from answers. Fill the Thin topics through Add › Import. More in [`UNITS_AND_TOOLS.md`](UNITS_AND_TOOLS.md).
2. **Reliability:** the multi-device first-answer undercount (reconcile from the server's calendar on focus), scanned PDFs as images to a vision model, cold starts (a waking message, or an always-on instance).
3. **Performance:** the API sends no compression (`compression` isn't in the backend), so a Large pack is 8.8 MB on the wire. It's worth trying, and worth watching what it costs on 0.1 CPU.
4. **Later:** spectating and ranked matchmaking once there are enough players, Web Push and a weekly summary after the iOS build decision, and Fix rounds on the bank, starting with the 1,305 answered questions.

**Limit:** the boot download is at 99.2% of its 700 kB budget, about 5.8 KB left. Everything new has to be lazy. If more room is needed, the next candidates are the Login page (7 KB of source, only for signed-out visits, though it'd add a request to their first paint) and the 139 KB stylesheet, whose theme blocks are the bulk.

**Testing:** under load, a full local run can fail tests that have nothing to do with the change: 5-second timeouts in the paper-set and quick-sheet tests, and `analyticsDashboardConcurrency`. Run it again before believing them. `e2e-authed` can run most of the way locally. The Auth emulator needs no Java, and a small stand-in on port 5000 replaces the backend, though screens then show thin data. CI still runs it for real. `a11y-sweep.spec.ts` finds rendered contrast and heading problems; run it when a colour or heading changes. A whole E2E run makes more requests than the server's default 3,000 per 15 minutes, so the Playwright config raises `RATE_LIMIT_GLOBAL_MAX` for its test server only. A run where everything fails on "Up next" after a certain point is that limit: look for 429s in the traces.

## 0c. Handover, third round of 2026-11-03

The owner's seven-PR plan: nothing folded away, board counts in Admin, a choice of mock draw, and a simpler, more visual app.

| PR | What |
|---|---|
| #208 | Today and Gauntlet with nothing folded; Topics chips |
| #209 | Board counts in Admin › Syllabus (`SystemConfig.boardBlueprint`), which replaces Subtopics and Bank vs board |
| #210 | Mock draw: Even spread (default), Board's counts, My own (`User.drawPrefs`) |
| #211 | Syllabus tiles with a sheet in `?topic=`; board items gone from it |
| #212 | How sure and Dread as two stacked sliders |
| #213, #214 | Practice tiles; Build your own is a hero card opening a sheet in `?build=1` |
| #215, #216 | 12 px text floor with a guard, `text-label`, one empty card for new accounts, Account's sticky jump strip |
| #217 | Question bank as Bank, Add, Review and Fix (`?view=`, `?how=`); AI models as one row a feature |

**Decisions:**
- Mocks default to Even spread, which deliberately undoes #206's automatic weighting. Board's counts is a choice.
- Build your own's hero card breaks the one-hero-per-screen rule, at the owner's request.
- The word "Dread" stays, and stored ratings are unchanged.
- Subtopic-level item counts wait for question tagging, because a paper can't draw by a subtopic yet.
- **The saved board blueprint is the owner's own** (12:21 UTC on 2026-11-03: unitemized topics share counts, and each subject totals 100). Never reset it.

**Left alone deliberately:** Syllabus (2,531 px on a phone) and Study plan (2,731 px) are long but hold real content. "Which mode do I use?" stays closed as optional help.

**Not verified:**
- A real phone or tablet, above all the sliders under a finger on iOS. Everything here was checked at emulated widths or with a real browser on stubbed data.
- A paper printout after the type changes.
- Subtopic ticking on production: the test write wasn't approved.
- The owner's pane account has no answers, so production only shows it the empty cards. Screens with answers were checked on stubbed data.

**Next, in order:**
1. **Features:** tag questions by subtopic (the card from the round before is still waiting), then subtopic counts and drilling. Fill the Thin topics through Add › Import. Battles with the same draw choice. Unit conversion, two-day board dates, offline handouts.
2. **Reliability:** multi-device first-answer undercount, scanned PDFs as images, cold starts.
3. **UI and UX:** first-run tour, notebook notes with their cards.

**Limit:** the boot download is at 98.7% of its 700 kB budget. New CSS goes in a lazy file imported by path (`ScaleSlider` is the pattern), and `:root` blocks can't go at the end of `index.css` (`themeMeta.test.js` parses them).

## 0b. Handover, second round of 2026-11-03

Six PRs from the owner's list, all merged or open as #207:

| PR | What |
|---|---|
| #201 | Rail from 600 px, phone bar hides on scroll, screen fixes, an E2E end-of-page guard |
| #202 | Subtopic tables, 631 seeded across 50 topics, Admin › Subtopics |
| #203 | Syllabus tab as a tracker and table of contents; Customize |
| #204, #205 | **Blank app after a deploy**, see below |
| #206 | PRC papers by the board's topic counts; Bank vs board; sideways phones keep the phone layout |
| #207 | Calmer Today; Quick sheet Hide answers and Print this sheet |

**The blank app.** A missing asset answered 200 with `index.html`, and `/assets/` was marked immutable for a year, so a device updating during a rollout could store the app page as a chunk in both the service worker's cache and the browser's HTTP cache. Now: missing assets 404, new file addresses (`v2-`), a new cache name, assets held a day, and a recovery script in `index.html`. `curl` looks healthy in that state: check `caches` and a plain `fetch` in the browser. A `fetch` with `cache: 'reload'` repairs the entry it reads, which hides the evidence.

**Decisions:**
- PRC's table of specifications (file `2024-40 Annex A`) stops at topic level, so subtopics are a suggested list, drafted by us and editable in Admin. CMO 88 s.2017's full text couldn't be fetched; a copy from the owner would let the lists be checked.
- Subtopic ticks are self-reported, because questions aren't tagged by subtopic.
- Rejected: a fixed `pb-24` (the overlap was mid-scroll), per-topic trend charts (no history stored, little data), switching whole topics off.

**Next, in order:**
1. **Features:** tag questions by subtopic, with AI help and review (drill a subtopic, tick from answers). Fill the Thin topics in Bank vs board through Import from another AI. Battles by board counts. Unit conversion, two-day board dates, offline handouts.
2. **Reliability:** read App health after a week. Multi-device first-answer undercount and streak flicker. Scanned PDFs as images. Cold starts.
3. **UI and UX:** rendered-axe heading pass and dark-theme contrast sweep. First-run tour. Notebook notes with their cards.

**Limit:** the boot download is at 98.6% of its 700 kB budget. Lazy-only shared code goes by subpath (see below); anything new on Today counts against it.

## 0a. Handover, 2026-11-03

The question-quality round, seven PRs from the owner's list:

| PR | What |
|---|---|
| #193 | PDFs extract again; high-yield admin section removed |
| #194 | LaTeX survives AI answers; explanations read in layers. 375 live questions repaired by `scripts/repairSwallowedLatex.sql` |
| #195 | Formula cards: no false rejections, Coverage panel, tags. 28 live cards re-tagged |
| #196 | Handouts: closing keeps your place, zoom works, clearer list |
| #197, #198 | Import from another AI (questions and cards), tolerant of what real replies do |
| PR 6 | Fix questions with another AI: export, compare, apply, regrade |

**Decisions:**
- **No Drive API PDF viewer.** The owner tried dragging across the Drive frame on a phone and it works.
- **Claude's free app gave the cleanest replies** in real tests. Gemini corrects itself mid-solution; those are flagged and the owner discards them.

**After PR 6 merges:**
1. Run one small round: export 5, fix them, apply. Include a test key change on a question with no learners' answers.
2. After a real cleanup round with key changes: `npm run recompute:theta -- --dry-run`, compare, then decide. It needs a `DATABASE_URL`, which isn't kept locally, so plan how to run it.
3. Render's free tier appears to have no shell. One-off data fixes have gone through the Supabase connection after the owner's explicit approval, with a trial that aborts first.

**Limits:**
- 16,333 questions at 25 per round is a long campaign. Only 1,305 have ever been answered, so that's the first target.
- The AI can be wrong. A person decides every key change.
- The boot download is at 98% of its 700 kB budget (it was 99.7%). `@ree/shared` now gives the browser `src/client.js`, which leaves out the modules only a lazy screen uses; those are imported by path (`@ree/shared/explanation`, `/modelJson`, `/paperSets`, `/questionReplace`, `/outsideScores`). A new module used only by lazy screens goes the same way: add it to `exports` and to `optimizeDeps.include` in `vite.config.js`. The server still gets everything from `index.js`.

**App health (#200, merged):** Admin › App health shows versions in use and errors from the app and the server. Check it before a change both sides depend on, and when something feels off.

**Decided against, for now:**
- **Sentry:** its SDK costs tens of kB against this budget and needs an account. App health covers what is needed today. Revisit if it stops being enough, for example if source-mapped stacks become necessary (the stacks shown are minified).
- **A version header on every request:** it would need a CORS change, and a frontend deployed before the backend would fail every request on preflight. A small daily POST can't break anything.
- **Long admin AI runs as server jobs:** the free-tier server sleeps, so a job would die with it, and importing from another AI has become the better path for bulk work.

## 0. Handover, 2026-10-31

Main is at `74647df` (#190), live on Vercel and Render. Fifteen PRs merged since 2026-10-28, in two rounds.

### What shipped

| PRs | Round | What |
|---|---|---|
| #176–#185 | CELE tracker → REE | Rating calculator; fuller outside-score log; key dates and rest days; optional review-center mode with lectures; sets to finish; your own links; topic self-rating and high-yield; review phases and playbook; shading reminder; accuracy by time of day; printable weak formulas and random topic. Mapping in `REE_IDEAL_APP_ROADMAP.md` §6. |
| #186 | Reliability A | Admin AI finishes. The server parses every JSON answer (`parseModelJson`, `@ree/shared`), Groq's `json_validate_failed` is salvaged, models that are listed but refused are skipped, each admin model gets about 45% of the budget, and the client retries once. Photos are scaled to 1600 px; ₱ renders inside math. |
| #187 | Reliability B | Back online without a reload: a half-open breaker and a reconnect key (`services/connection.js`), screens fetch again on recovery, a **Reconnecting…** pill, a fresh socket token, `lazyWithRetry`. |
| #188 | Reliability C | Formula cards are formulas and constants only (concept cards retired, re-typed in Admin). No note button. Subject → Topic browsing, a **Quick sheet**, a plainer card face, and Admin **From a file**. |
| #189 | Reliability D | Library tabs: Handouts (default, with **Your links** under it), Formula cards, Unit conversion (**Soon**), Notebook, Bookmarks, Imported quizzes. |
| #190 | Update delivery | New versions reach every device, never mid-exam (`services/appUpdate.js`). See the incident below. |

### Incident: merged and deployed, but not on devices

**What happened.** #187 set the service worker to `prompt` so that an update wouldn't reload the page mid-question. A new version then waited until every tab and installed-app window was closed, so #188 and #189 sat unused for hours.

**Fixed in #190:**
- **Takeover:** `registerType: 'autoUpdate'` again.
- **Reload timing is the app's** (`onNeedReload` → `onNewVersionReady`): calm screens only, never exam or practice screens.
- **Update checks:** every 15 minutes, on returning to the app, and on coming back online.
- **Self-heal:** a `/version.json` beacon is compared with the build that's running; a stuck worker is cleared, once per version.
- **Visible version:** Account › About this app shows it, with **Check for updates**.
- **Guard:** `check:sw` fails the build if `sw.js` loses `skipWaiting()`/`clientsClaim()`, or if the beacon is missing or precached.

**Rules from this:**
- Never go back to `prompt`.
- When something is "merged but not live", first compare the live chunk on Vercel with Account › About this app on the device.

### Verified live today (2026-10-31, signed in as admin in the app's browser pane)

- **Version and update path.** `/version.json` is `74647df`, served `no-store`. The live `sw.js` has `self.skipWaiting()` and `clientsClaim()`. One `registration.update()` moved a #189 tab to the new worker with no waiting step, and the next load showed **Version 74647df**. **Check for updates** works.
- **Library.** The tab order is right, Handouts is the default, and **Your links** sits under the handouts.
- **Formula cards.** The kinds are All / Formulas / Constants: EE 11 + 3, ESAS 8 + 6, Math 12 + 6. There is no "Add a note". The EE Quick sheet renders topic headings, 14 rows and no KaTeX errors.
- **Admin › Formula cards.** **From a file** and its file input are there. No retired concept cards are listed.
- **Admin › AI models.**
  - Groq: 11 models. OpenRouter: 420 (19 free). Gemini: 60. Cerebras: **no key**.
  - Every feature's first model works.
  - `gemini-2.5-pro` is out of every chain. The picks resolve to current models (Qwen3.8, Nemotron 3 Ultra, Gemma 4 31B, Gemini 3.1 Pro preview), so no keyword update is needed yet.
  - Two backups are rate limited on free quota: Gemini 3.1 Pro preview and OpenRouter's Gemma 4 26B.

### Not verified yet (do these first next session)

1. **Admin AI end to end on Render:** generate 10 questions with the double-check, extract from a full-size phone photo, and **From a file** on a short reviewer (photos and a PDF). Each must finish without a 502. This step was skipped this session because it spends shared free quota.
2. **Offline drill:** with DevTools offline for about 20 s, Today, Progress and Library heal without a reload. Also do a cold start after more than 15 minutes idle.
3. **The update path on a phone:** the installed app reaches the next deploy by itself, and the reload waits while on `/simulator`.
4. **Learner screens on a phone** (375 px): Quick sheet, Your links under Handouts, the Unit conversion tab.
5. **Signed-in e2e passed on #190's CI;** nothing else is owed there.

### Owner actions (new)

- [ ] **On every device, close every REE.ai tab and the installed app once, then reopen.** A tab still on #187–#189 needs one more load to get #190's update code; after that, updates arrive by themselves.
- [ ] **Optional: set `CEREBRAS_API_KEY` on Render** (free). It fills the second slot of the writing, explain and practice chains, which are empty now.
- [ ] **Gemini 3.1 Pro preview is over its free quota.** It is the sixth model in admin writing, so it costs one quick 429 at worst. Either leave it, or use a paid Gemini key if you want Pro answering.
- [ ] **Delete the test key date "LIVE CHECK preboard"** on the Variares account (Progress › Study plan › Key dates), left from the CELE live check.

### Improvements and next features (prioritised)

**P1: reliability and visibility**
1. **Know who's stale:** send `X-App-Version` with every API request. The server logs it, and Admin shows the versions in use this week. The #190 incident would have been visible in minutes.
2. **Sentry (or similar) for the client and the server.** The DSN has been open since the October audit. Unhandled errors, chunk-load failures and AI exhaustion would show up without a user report.
3. **Long admin AI work as server jobs:** generation, from-a-file and the double-check would run as a background job with progress polling, instead of a 110 s HTTP request per batch. Batches survive a closed tab, and Render's request window stops mattering.
4. **From a file reads PDF pages as images:** render each page with pdf.js to a canvas, then send it to the vision chain. PDF text loses fractions, subscripts and square roots, so formula sheets come out better from images.
5. **Render cold starts** (30–60 s) remain the single biggest wait. Options:
   - Starter plan;
   - caching read-mostly endpoints (TOS, flags, reference cards) at the edge;
   - an always-on keepalive while the app is open.
6. **Multi-device:** the first answer of the day can undercount, and the streak can flicker (open since #137).

**P2: UI and UX**
1. **Quick sheet as a self-test:** a **Hide answers** toggle that blanks the formula column until tapped, and **Print this sheet** (reusing the weak-formula print styles) for a whole subject or topic.
2. **Notebook › My notes:** card notes now live only there. Show each with its card (formula preview, a link to open the card), since the card itself no longer shows the note.
3. **Library › Handouts:** search across handout titles and folders, and **Recently opened** at the top.
4. **The Reconnecting… pill on phones:** it lives in the sidebar badge. Confirm the phone header shows the same state, and add it if not.
5. **Today's density:** the countdown, phase pill, lead card and tiles compete on a phone. Consider one hero and a collapsible "More for today".
6. **Accessibility:** the rendered-axe heading pass and a dark-theme contrast sweep (open since the October audit).
7. **First-run tour** of the five destinations, and what to do on day one: placement test, then exam date, then plan.

**P3: features**
1. **Unit conversion** (the tab is waiting): power (kW / hp / BTU/h), wire sizes (kcmil / mm² / AWG), temperature, energy, per-unit to a new base, and Δ–Y.
   - Offline, with pure functions in `@ree/shared`.
   - Each conversion links to its formula card.
2. **Local-first handouts and links:** files and links kept only on the device (IndexedDB or OPFS), working offline, with no server copy. This is the second half of the Handouts design.
3. **Two-day board:** `User.examDate` holds one date, but the REE board runs over two. The countdown, phases and plan should know both days.
4. **Review-center import:** a lecture schedule from CSV or an `.ics` calendar, instead of typing it in.
5. **Formula-card recall drill:** show a card's name and ask for the formula, self-graded, feeding the same spaced review.

### Working notes for the next session

- **Worktree first:** in a fresh worktree run `npm ci` first. Branch each PR from a freshly pulled `main`; the user merges, then asks for the next step.
- **Gates:**
  - root `npm test`;
  - in `ree-tracker`: `npm run lint:ratchet` (baseline 0); `VITE_BACKEND_URL=http://localhost:5000 npx vite build`; `npm run check:sw`; `npm run check:bundle`;
  - in `ree-tracker-backend`: `npm run audit:auth`.
- **Known flake:** `PrintSet` "edits an item in place" times out only under full-suite load. A test waiting on a lazy chunk needs `{ timeout: 5000 }`.
- **Shell edits on Windows:** bash heredocs that hold Python sometimes fail to parse. Write a temp `.py` file, or use the Edit tool.
- **FEATURES.md** is updated in every PR (`CLAUDE.md`).
- **E2E coupling:** before changing screen copy, check `e2e-authed/` (the sign-in waits on Today's "Up next").
- **Live checks:** use the app's browser pane, signed in. The pane can screenshot a blank main area; use `zoom` or read the DOM.

## 1. What just shipped

**The trust-the-bank release (after #156).** Verified first (2026-10-19): CI green, Vercel on ceb38ef with no runtime errors, `/healthz` all ok (Groq, OpenRouter, Gemini), migrations through `20261018000000` applied, CRON_SECRET working. Then:
- **The key is always one of the options:** `matchOption` (`@ree/shared`) gives a key its option's exact text when it differs only in form (`$`, spacing, a label, a closing full stop), and every live write refuses a key that matches no option.
- **Answer positions fixes keys in one press** (`POST /api/questions/option-audit/fix-keys`). The live bank had 4 ungradeable rows; 3 are fixable this way, the 4th has two identical options and needs a hand edit.
- **The app wakes the backend when it opens** (`services/wakeBackend.js`), because GitHub ran the 10-minute keepalive only every 2 to 6 hours.
- **RLS on every table** (`20261019000000_rls_on_every_table`), with a DB test that fails on a new table without it.

**The shuffled-choices release (after #155).** Pressing A every time scored close to half a session: the key was stored first far more often than not. One commit per part, then the review's fixes:
- **One seeded order** (`@ree/shared` `optionOrder`): an unbiased shuffle keyed on the sitting and the question. "All of the above" stays last; a question whose choices name others by letter ("Both A and B") keeps its order.
- **Every answering screen** shows it, stable within a sitting (reloads, Next/Back, battle rejoins) and new each sitting: Practice and everything it runs, the Board Simulator, battles (questions too, per player), the Gauntlet, the placement test, Bookmarks and the printed paper. Grading compares text, so nothing else changed.
- **Reviews show the order seen,** rebuilt on the server from the sitting's id when the sitting is tagged `optionOrder: 'seeded-v1'` (no migration).
- **No lean at the source:** new questions are stored shuffled (submit, create, publish); grid edits keep each choice in its slot; the AI prompts ask for a random key position and no "option B" in explanations. **Admin › Question bank › Answer positions** shows the key's share per letter and the rows to fix.
- Checked in a browser: always pressing A in Practice got 5 of 19 right, with the key spread over A–D; a mock board kept its order through a reload and in its review, and the next sitting drew new orders.

**The learning-loop release (after #154).** One commit per part:
- **Hardening:**
  - `GET /api/battles/:id/spectate` is players-only, like `/replay`;
  - a request budget per signed-in learner (300 per 15 minutes, `RATE_LIMIT_USER_MAX`), so a class on one Wi-Fi no longer shares one budget; the per-address limit stays as a flood guard (3000, `RATE_LIMIT_GLOBAL_MAX`);
  - `e2e-authed/screens.spec.ts` opens every screen and tab as a seeded admin and fails on any page error or error screen.
- **Where to start keeps moving:** past 30 answers, Today applies the floor rule to the forecast's projections. A subject projected under 50% gets "Lift ESAS above the 50% floor" right after the loop.
- **Formula cards ↔ questions:**
  - a missed question links to its topic's cards (Practice, a sitting's review, Notebook › Mistakes);
  - Formula cards opens at a topic (`{ subject, topic }` state);
  - a card review ends with "Practise these topics", two questions on each topic rated.
- **Weekly focus goal:** Progress › Habits › Focus time › This week, against a goal in hours, split by board weight (migration `20261018000000_weekly_focus_goal`).

**The polish-and-features release (after #153).** One commit per part:
- **Copy:**
  - plain names ("Start mock board", "Take a mock board");
  - plain server messages, with a backend copy guard;
  - Sync issues names each item by what it was;
  - honest web notification copy;
  - a next step on every empty state.
- **Onboarding and adaptive practice:**
  - a floor-aware "where to start";
  - the placement result leads with it and asks for the exam plan;
  - a first-run card, "Welcome" on a first visit, and "Early estimate" badges;
  - Today follows the plan for new learners;
  - an **Adaptive set** in Practice (`POST /api/exams/next-item` with `withKey`, falling back to an on-device picker offline).
- **Battles:**
  - Past battles in Exams › Battles;
  - a players-only replay with everyone's picks in a battle's review;
  - **Rematch** (migration `20261017000000_battle_rematch`).
- **Notebook and planner:**
  - a timed **Mistakes mock**;
  - "Why you miss, by week";
  - formula cards rated inside Today's loop;
  - a study plan weighted by open mistakes, with formula-card days.
- **Code health:**
  - lint ratchet 30 → **0**;
  - Practice no longer re-renders every second;
  - boot payload ~651 → **625 kB** (Firebase Storage is lazy, react-router chunked);
  - narrow store reads;
  - a focus block ends on time during exams;
  - dead code removed;
  - a module-name case guard.
- **Accessibility:**
  - ink tokens so every themed button and banner passes 4.5:1 in all 13 themes;
  - an `h1` in a running Practice session, and no skipped heading levels;
  - focus rings that survive forced colours;
  - keyboard-reachable admin rows;
  - 44px touch targets;
  - a tap-to-open glossary;
  - the Pomodoro gives way to the Scratchpad;
  - signed-in axe scans at WCAG 2.2 AA on six screens, a dark theme and a phone.

**#143: correctness, exam realism, a UI pass on every page.** Highlights:
- the PRC weighted-average verdict;
- the sitting review;
- the server-side Gauntlet ladder;
- the Exams/Progress/Library hubs.

**#144:**
1. **Battles always finish, and a player who left can come back.**
   - `BattleParticipant` rows hold each player's answers.
   - `services/battleLifecycle.js` settles a battle exactly once after its time limit plus 30 s, from the timer, a sweep or a read.
   - Return to battle restores your answers and the server's clock.
   - A running battle's review says when it opens.
2. **Notebook** (Library › Notebook):
   - mistakes derived from attempts, with cause tags, Fixed, and Practise these;
   - personal notes on questions and formula cards.
3. **Spaced repetition for formula cards:** Again / Hard / Good / Easy in study mode, "N cards due", and a Today action. SM-2 lives in `@ree/shared`.
4. **Focus-time logging** from the Pomodoro, with Progress › Habits › Focus time against the PRC weights.
5. **Scheduled reminders:** `POST /api/cron/reminders`, run hourly by `.github/workflows/reminders.yml`.

## 2. Owner actions (needed now)

- [x] **Keepalive moved off GitHub's scheduler** (2026-10-19), which ran it every 2 to 6 hours. The Supabase job `keep-backend-awake` (`pg_cron` + `pg_net`) calls `GET /health` every 10 minutes, 06:00–23:59 Manila. See it with `select * from cron.job;`, its results in `net._http_response`; remove it with `select cron.unschedule('keep-backend-awake');`. The GitHub workflow stays as the `/healthz` check.
- [x] **After the deploy, open Admin › Question bank › Answer positions** and press **Use the option's text** for the 3 fixable keys; give question `201494a1…` (two identical options, "F = A'B'C + A'BC' + AB") a real fourth option and key by hand.
- [ ] **Fix the questions Answer positions lists under "math that may not render" and "two identical options"** (36 and 11 on 2026-10-19), by pressing each id to open it in the editor. Question `201494a1…`'s third option ends in a stray `$$` (`$F = A'B'C + A'BC' + AB'$$`); drop one `$`.
- [x] **`GROQ_API_KEY` and `OPENROUTER_API_KEY` set on Render** (2026-10-13). Optional backup: `CEREBRAS_API_KEY`. Open Admin › AI models and press **Test all models**; a model shown as "Not offered" is skipped automatically, and can be replaced with `AI_CHAIN_<TASK>` on Render or in `src/config/aiModels.js`.
- [ ] **Check Render's build command** (backend service → Settings → Build Command) reads `npm install && npx prisma generate && npm run migrate:deploy`, as in `render.yaml`. A Blueprint-synced service picks it up by itself; otherwise paste it in. The old command still works, it just doesn't retry when the database's connection pooler is momentarily full.
- [x] **Set `CRON_SECRET`** (done 2026-10-13; the reminders run answers 200). Generate one long random string and set it in two places:
  - Render → the backend service → Environment;
  - GitHub → Settings → Secrets and variables → Actions.

  Until both are set the reminder route answers 503, and the workflow skips with a notice.
- [ ] **Finish push (Phase 4.2, user-side)**, per [`docs/mobile/capacitor-android.md`](./mobile/capacitor-android.md):
  1. Put `google-services.json` in `ree-tracker/android/app/`.
  2. Build in Android Studio.
  3. Flip the `push-notifications` flag (Admin).
  4. Verify with `POST /api/admin/push-test`.

  Scheduled reminders and streak pushes reach phones only after this. Until then the on-device reminder stands in.
- [x] **Check the deploy ran the migrations** (checked in the database 2026-10-19: through `20261018000000`). The Render build runs `prisma migrate deploy`; its log should list the migrations `20261011000000` to `20261018000000` (the last two are the battle rematch link and the weekly focus goal).
- [ ] **Run the manual checks** listed in #144: the battle scenario on two devices, a card review cycle, a focus block, a mistake tag, a note, and a reminder (after the two items above).
- [ ] **Open Admin › Question bank › Answer positions** after the deploy. Reword the explanations it lists as naming an option by letter ("option B is wrong"): the choices are shuffled now, so those letters no longer match. Fix any answer it lists as not one of its options (those can't be graded). Existing rows keep their stored order by design; learners never see it any more.
- [ ] **Close the Phase 3 gate:** run one AI-generated batch through the review loop (edit and reject at least one item, approve the rest). See `ROADMAP.md`.

## 3. Known limits and debt (worth fixing)

**Shuffled choices**
- **The old-app window.** A battle is tagged as shuffled when it's created, so a player still on a cached older app (before the update toast) sees a different order than their review lists. It closes once the app updates. Practice, mocks, the Gauntlet and the placement test are tagged by the app that showed them, so they're unaffected.
- **Reviews rebuild the order from the live question.** If an admin changes a question's number of choices after a sitting, that sitting's review lists them in a different order than was shown (a battle uses its own snapshot, so only the count matters there). Storing the order per attempt would close this, at the cost of a column.

**Battles**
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
- **Boot bundle:** 675 kB of the 700 kB budget (96.5%, 2026-11-14). Before adding anything to the shell, look at what `@ree/shared` and the shell pull in eagerly.
- **Not done:** memoising `ExamNavigator`'s 100 buttons and `AnswerSheet`'s 400 bubbles. The exam clock no longer re-renders them every second, so they only re-render on an answer; worth it only if a profile on a low-end phone says so.
- **Rate limits:** 300 requests per signed-in learner per 15 minutes (`RATE_LIMIT_USER_MAX`), and a per-address flood guard of 3000 before sign-in (`RATE_LIMIT_GLOBAL_MAX`). Both are in memory, so with two backend instances each counts on its own (as with live battle rooms). One address signed in as several accounts can now send up to 3000 a window where it was 300; the only routes open without sign-in are `/api/config/tos` and the secret-guarded cron route, so that's accepted.

**Tests** (done in the release after #144)
- Signed-in Playwright specs run on the Firebase Auth emulator with the real backend (`ree-tracker/e2e-authed/`, CI "E2E (signed in)"). Add a spec there for each new signed-in flow.
- The two-client battle test lives in `tests/battleTwoClients.test.js`.
- CI applies the migrations to a real Postgres, checks them against `schema.prisma`, and runs `tests/integration/*.dbtest.js` (`npm run test:db`).
- `e2e-authed/screens.spec.ts` opens every screen and tab as a seeded admin and fails on any page error or error screen. Add new routes and tabs to its list.
- **Battle keys and the offline pack:** the question lists and next-item leave out a running battle's questions, but an offline pack downloaded before the battle already holds their keys. That's the cost of Practice grading offline; the battle's time limit is the real guard.

**Phase 2 gate:** axe runs in CI on Today, Habits, Exams, Library › Notebook, Progress › Overview and a running Practice session (WCAG 2.2 AA), plus Today in the ocean theme and on a phone. Lighthouse on signed-in screens is still manual.

## 4. Ideas that would help learners (candidates for the next plan)

**Using the new data**
- ~~**One "Today" study loop**~~ shipped, and the due formula cards now come in the same session (up to 8).
- ~~**Study plan generator** with cards and mistakes~~ shipped: open mistakes raise a topic's priority, and days with 5+ cards due get a cards task. Focus time is shown beside the plan, not fed in (display only by design).
- ~~**Mistake patterns over time** and a **mistakes-only mock**~~ shipped (Notebook › Mistakes).
- ~~**Placement follow-up**~~ shipped: past 30 answers Today applies the floor rule to the forecast. Still open: a whole "where to start" card on Progress, not only Today's action.
- ~~**Formula ↔ question links**~~ shipped both ways. Still open: Today's loop could add a due card's topic questions on its own.
- ~~**Focus goals**~~ shipped as one weekly goal split by board weight. Still open: a reminder when a week is behind, and a per-subject goal the learner sets by hand.

**Battles**
- ~~Rematch, and a battle history with the per-question replay~~ shipped: Exams › Battles › Past battles, everyone's picks in a battle's review, and Rematch from the results, the review and the history. Spectate stays players-only; a screen for others needs an opt-in first.
- Ranked matchmaking by Elo (a queue rather than invite codes).

**Reach and polish** (left out of the last release by choice; still the next obvious set)
- An install prompt for the web app, data export (the notebook to PDF, answers to CSV), and an Admin switch for feature flags (`useFlag` already reads them).
- Web Push for browser users; a reminder minute, not just the hour; quiet days; a weekly summary push.
- iOS build (Capacitor), and Play Store signing.
- Search across notes; notes on topics as well as questions and cards; export the notebook to PDF.
- Offline: notes, mistakes and card reviews already paint from cache and queue writes. Practising a formula-card review offline works once the cards are cached.

## 5. Where the new code lives

**The learning-loop release**
- Rate limits: `ree-tracker-backend/src/middlewares/userRateLimit.js` (called from `authMiddleware`), the address limit in `server.js`.
- Where to start: `forecastPlan` in `ree-tracker/src/features/exams/startingPlan.js`, used by `features/today/{TodayPanel.jsx,todayActions.js}`.
- Cards ↔ questions: `ree-tracker/src/features/reference/{topicCards,useTopicCards,TopicCardsLink,practiseTopics,PractiseTopicsButton}`.
- Focus goal: `src/routes/focusRoutes.js` (`PUT /focus-goal`), `src/services/focusTime.js` (`week`), and `features/analytics/sections/{FocusGoal.jsx,weeklyGoal.js}`.

**Battles**
- Backend: `ree-tracker-backend/src/services/battleLifecycle.js`, `src/sockets/battleSocket.js`, `src/routes/battleRoutes.js`, `src/utils/battleLogic.js`.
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

## 6. How to validate a change

Run from the repo root:

```
npm run test --workspace=ree-tracker
DATABASE_URL=postgresql://localhost:5432/dummy npm run test --workspace=ree-tracker-backend
npm run lint:ratchet --workspace=ree-tracker        # must not rise above the baseline
VITE_BACKEND_URL=http://localhost:5000 npm run build --workspace=ree-tracker
npm run check:bundle --workspace=ree-tracker        # boot payload ≤ 700 kB
npm run check:sw --workspace=ree-tracker            # per-user routes stay out of the shared cache
npm run audit:all --workspace=ree-tracker-backend   # SQL interpolation, route auth/authz, secrets
cd ree-tracker-backend && DATABASE_URL=postgresql://localhost:5432/dummy npx prisma validate
```

With a local Postgres (CI runs both):

```
cd ree-tracker-backend && DATABASE_URL=… npx prisma migrate deploy && DATABASE_URL=… npm run test:db
cd ree-tracker && DATABASE_URL=… npm run e2e:authed   # Firebase Auth emulator + backend + Vite; PW_CHROMIUM_PATH for a local Chromium
```

After pulling a change to `packages/shared`, restart Vite with `--force` (or delete `ree-tracker/node_modules/.vite`): Vite pre-bundles the CommonJS package once and doesn't notice its edits, so a new export reads as "is not a function" in dev. CI starts clean.

House rules:
- Migrations are additive only. Generate the SQL with `prisma migrate diff`.
- New per-user routes go under `/api/user/...`.
- Owner-scoped writes use `userId: req.user.id`.
- Update `FEATURES.md` in every commit that changes a feature (see `CLAUDE.md`).
