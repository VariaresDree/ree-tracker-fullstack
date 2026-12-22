# A forecast learners can trust, and lighter syncing: design

Date: 2026-12-22. Status: approved 2026-12-22 (approach A).

## Why

Learners preparing for the REE board use the app to decide what to study next. Today picks that step from the
forecast. The audit of 2026-12-22 found that the forecast is the app's least reliable number. It also found that
practice sends far more traffic than it needs, the server packages need security updates, and a few bugs quietly
distort what learners see.

## What the owner and learners will notice

- **The forecast shifts once, then settles.** It moves about 2 points a day instead of about 8.
- **Subjects without evidence say so.** The card shows "No first tries counted yet: average assumed" under the number.
- **Pass chance history restarts** on release day, because the old figures were a different measure.
- **Practice looks the same.** It sends about a tenth of the saves.
- **Nothing is removed.** Rankings, Readiness, the Ability trend and practice levels keep their current methods.

## Goals and how we'll know

| Goal | Before | Target | Measured |
|---|---|---|---|
| Forecast beats a coin flip on the next day's new questions (log loss, lower is better, coin flip = 0.693) | 0.722 | 0.67 or lower | 0.659 |
| Average error on a day's score | 13.8 points | 11.5 or lower | 11.3 points |
| Day-to-day movement of the projected score | 9.3 points | 3 or lower | 1.9 points |
| Requests to save and refresh a 20-question practice set, taking about 12 minutes | about 40 | 6 or fewer | 5, in tests; not yet seen live |
| Whole-bank scans for counts | four on every bank-totals request, and one each for two other counts every 5 minutes | one shared scan every 30 minutes, or after a bank edit | done |
| Critical or high advisories in packages the live app uses | several | none, after the last pull request | none in code the app runs (below) |

The first three come from replaying real history. For each learner and subject, each study day is predicted from earlier
answers only, once there are 30 or more. The table is over 7,413 first answers, with the error
measured on the 103 days that had 20 or more. The design first gave 0.728, 13.1 and 8.3 points over 8,031 answers and
109 days; the shipped forecast leaves out answers with no recorded choice, so it was measured again without them. Nearly
all the evidence is Mathematics: 98 of the 103 days.

Some error is luck and can't be removed. On the design's larger set, plain first-try accuracy scored 0.664 and 10.9
points, so the new forecast is about as accurate as that, and also handles difficulty, thin records and the pass rule.

**Limit:** the new difficulty scale was chosen from this same history, so its figures are slightly flattering. It beat
today's method in both halves when the history was split in two.

**Advisories left:** `firebase` (`@grpc/grpc-js`, its server-only part, not in the browser build), `prisma` (its
command-line tool) and the Capacitor command-line tool. None runs in the live app or server.

**Correction:** the audit summary said the error would fall "from about 14 points to 11". Measured on the same days,
the design's set gave 13.1 to 11.2, and the shipped forecast 13.8 to 11.3.

## Non-goals

- Changing how Rankings, Readiness, the Ability trend, the placement test or practice levels are calculated.
- Calibrating each question. Only 250 of 35,916 questions have 10 or more first answers, so there isn't enough data.
- Reminders and return nudges (approach C). They're the natural next round.
- Splitting every large file. Only the two that this work changes are split.

## Anti-goals

- **No answer is ever lost** to make syncing lighter.
- **No number changes without warning.** The owner sees before-and-after figures for every learner first.
- **No paid service, new always-on process or new dependency.**
- **No learner's name or data, and no handout content, in the repository.** It is public.

## Constraints

- React and Vite on Vercel; Express and Prisma on one free Render instance (0.1 CPU); Supabase Postgres in Singapore,
  about 200 ms per round trip.
- First download stays under 700 kB (it is 687 kB).
- Existing components, theme colours and wording style. `FEATURES.md` is updated in the same commit as each change.
- No database migration is needed. Any live-data change needs the owner's explicit approval.
- The frontend and backend deploy separately, so each change must work with the other side's previous version.
- All existing checks stay green. Baseline on 2026-12-22: 5,382 frontend and 3,050 backend tests passing.

## What's wrong today

### Forecast (`routes/forecastRoutes.js`, `services/telemetryService.js`, `engine/irt.js`)

- **Repeats count as new evidence.** 31% of answers are repeats of a question already seen. Learners get 79% of those
  right, against 59% on first tries.
- **It forgets quickly.** The estimate is updated one answer at a time with a floor on its certainty, so only the last
  20 to 35 answers really count.
- **The difficulty scale is off.** The model treats easy, core and complex as far apart (-1, 0, +1). In Math, first-try
  accuracy is 65%, 64% and 54%.
- **It changes by itself.** The score curve is built from a random sample of 1,500 questions, redrawn every 10 minutes.

### Speed and traffic

- **One save per answer.** The save waits 1.5 seconds, but a question takes about 35. Since 10 October, 6,954 saves
  carried exactly one answer. Each runs about 15 database steps, then reloads a dashboard nobody is looking at.
- **A learner can hit the limit.** The busiest stretch was 100 answers in 15 minutes, which is at least 200 requests
  against a limit of 300. An adaptive set adds one more request per answer.
- **Bank counts reread everything.** The Library summary, topic count, bank totals and score curve each scan all
  35,916 questions (0.15 to 1 second each).

### Bugs

| Bug | Where |
|---|---|
| The ability chart loads the oldest 120 study days, not the newest. Learners are close to passing that | `analyticsRoutes.js` (`thetaHistory`) |
| Adaptive sets count an answer twice once it has been saved | `examRoutes.js` (`/next-item`) |
| Answers left over from an earlier session are filed under the current one | `useStore.js` (`flushQueueToCloud`), `useSyncLifecycle.js` (`onHide`) |
| Questions left blank in a mock or battle lower topic mastery and create review cards | `telemetryService.js` |
| A question left blank in the Gauntlet is graded as a wrong answer, so it would lower ability and rank | `telemetryHelpers.js` (`mapAttemptRows`) |
| Answers saved after midnight can leave a study day out of the streak | `telemetryService.js` |
| Skipped answers are never reported back, though the app checks for them | `analyticsRoutes.js` (`/telemetry-bulk`) |
| The Library's "Refresh counts" button does nothing | `metadataRoutes.js` (`/vault/resync`), `LibraryOverview.jsx` |

Mock and battle blanks are already kept out of the ability estimate, Rankings and the mistakes list. The Gauntlet bug has
not affected anyone yet: only 9 Gauntlet answers are recorded, none of them blank. No live
streak is wrong today, but saving less often would make the midnight case more likely, so it is fixed in the same pull
request.

## Approaches

### The round

- **A. Trust first (picked).** Security, forecast, lighter syncing, faster counts, fixes. Every forecast shifts once.
- **B. Invisible only.** The same without the forecast. Numbers stay unreliable.
- **C. Bring learners back.** Reminders first. They would return to a forecast they can't trust.

### How the forecast estimates ability

- **Reuse the Rankings method (picked).** First tries only, weighted to the last 60 days, up to 180. It already exists,
  is tested, and gives an honest range for thin records.
- **Repair the running estimate.** Smaller, but it keeps counting repeats and depends on how answers are grouped.
- **Plain accuracy per subject.** As accurate on average, but it ignores difficulty and has no range for thin records.

### The difficulty scale

- **-0.1, 0, +0.3 for easy, core, complex (picked).** Learned from the data, and it puts a subject with no answers at
  about 60%, which matches the 59% first-try average.
- **-0.9, -0.9, -0.6.** Fits practised subjects equally well, but would show an unpractised subject at 85%.
- **A scale per subject.** Slightly better, but ESAS and EE have too few answers to trust it yet.

### When practice saves

- **Every 10 answers or 5 minutes, and whenever practice ends, closes or is left (picked).**
- **A longer pause (30 seconds).** Questions take about 35 seconds, so it would still save nearly every answer.
- **Only at the end.** Fewest requests, but other devices and reminders would lag for a whole session.

## The design

### 1. Security updates

- Take every compatible fix `npm audit` offers, in the single root lockfile. The lockfile must keep the packages for
  every platform: see the note at the top of `.github/workflows/test.yml`.
- In `server.js`, move the per-address request limit above the step that reads request bodies, so oversized or malformed
  requests are limited first.
- **Left for later, with the reason written in the pull request:** `firebase` (its advisory is in a server-only part
  the browser doesn't use), `katex` and `remark-math` (low severity, major versions).

### 2. The forecast

**Ability.** A new `services/forecastAbility.js` returns, for one learner:

- per subject: `theta`, `se` and `answered`, from `rankScores.firstTries` and `eapEstimate`;
- overall: the board-weighted average (Math 25, ESAS 30, EE 45) and its spread, used for the topnotcher chance.

A subject with no first tries gets the neutral starting point (`theta` 0, `se` 1). `forecastRoutes.js` uses this
instead of `User.thetaRating` and `UserAbility`. Nothing writes to those two differently.

"First try" means the same as in Rankings: graded answers only. Choices weren't stored before about 10 October, so
answers from before then aren't counted. One of the 24 learners has no counted answers at all.

**Difficulty.** The new scale lives in `engine/forecast.js` and applies only to the forecast's ability estimate and
score curve. `ORDINAL_TO_B` stays as it is for Rankings, the placement test and practice.

**Score curve.** Replace the random sample with one grouped count of live questions by subject, difficulty and stored
parameters. The result is exact and doesn't change between loads. The placement test uses the same helper
(`referenceFormCache.getTccBySubject`), so it gets the exact count too, on its current scale. Its ability estimates stay
identical. Its projected scores already vary slightly with the random sample, and will stop varying.

**Speed.** `eapEstimate` first adds up the weights of identical items (same difficulty, same result). The answer is the
same and it does far less work, which matters on 0.1 CPU. Rankings gets the same speed-up.

**Version.** `MODEL_VERSION` becomes `v3-first-tries`. Old snapshots already count as stale when the version differs,
and the trend already shows one version only.

**The card** (`TrajectoryCard.jsx`):

```
Projected rating by subject            floor 50% · pass 70%
Math   62% (52–71)
ESAS   60% (27–89)   No first tries counted yet: average assumed
EE     41% (28–55)   below the 50% floor
```

- The label shows only when `answered` is exactly 0. If the field is missing (older server), no label shows.
- One wording covers both cases: never answered, and answered only in ways that don't count (before 10 October, or
  self-graded). The second applies to 3 learners in EE and 2 in ESAS, so "No answers yet" would be wrong for them.
- One sentence is added to the card's description: "It counts your first try at each question, recent ones most."

**What to expect** (preview on 24 learners with answers, calculated locally on 2026-12-22):

- The projected average moves by -10.8 to +14.7 points, with a middle value of +0.8.
- Pass chance changes most where it was least justified. The learner-by-learner table goes to the owner only.
- 16 of the 24 have no counted EE answers and 17 have none in ESAS. Those subjects now show about 60% with a wide
  range. "Most leverage" becomes EE for 20 of the 24, which steers Math-only learners to the heaviest subject.

**Approval gate.** This pull request adds one script that runs the real forecast code on rows exported by a read-only
query. The rows and results stay in `.coachg/`, which git ignores (create it if missing). It produces:

- a table of every learner, old and new;
- the first three figures in the goals table, measured the same way.

The pull request waits for the owner's yes on both. A missed target doesn't block it automatically: the owner sees the
miss and decides.

### 3. Tidy the sync code first

A pull request that moves code and changes no behaviour, so the next one is easy to review:

- the answer queue and its sending code move out of `store/useStore.js` (917 lines) into their own file;
- the steps inside `recordAttempts` in `telemetryService.js` become named functions: session, activity and streak,
  topics and mastery, review cards, ability.

Existing tests must pass without edits, other than import paths.

### 4. Lighter syncing

**When answers are sent.** Practice holds answers while its screen is open with a session running, and sends them when
the first of these happens:

- 10 answers are waiting, or the oldest has waited 5 minutes;
- the session ends, or the learner leaves the practice screen;
- the app is hidden or closed, or the connection returns.

Outside a running practice session, everything sends as it does now. The 15-second safety net follows the same rule, so
it doesn't send early. Mock boards, the Gauntlet and battles have their own saving and aren't touched.

**Why nothing is lost.** Each answer is still written to the device as it's given, copied again when the app hides, and
deduplicated by the server. Only the network send waits.

**Dashboard.** Skip the reload while practice is holding answers. Do one reload when practice ends or is left. Practice
already refreshes its numbers at the end, so make sure that counts as the one.

**The sync badge.** While online, answers being held on purpose aren't shown as "waiting to sync". Offline, all are.
The log-out warning always uses the true number.

**Session filing.** Each queued answer carries its own session, mode and subject from the moment it's given. A send
contains answers from one session only, and the next send takes the next session. Answers queued by the older app
version have none, so they use the current session as today.

**Adaptive sets.** The app marks which of the session's answers are still unsent. The server applies only those on top
of the saved level, and still uses all of them to spread topics. If the mark is missing, it behaves as today.

**Streak.** When a save adds a new study day, the streak is recounted from the study calendar (`ActivityLog`): the run
of consecutive Manila days ending on the latest day with answers. The rule for whether a streak is still alive
(`effectiveStreak`) stays the same.

**Skipped answers.** `/telemetry-bulk` includes `skipped` in its reply.

**Side effect to expect.** The Ability trend, Readiness and practice levels keep their method, but it reacts a little
less sharply when answers arrive in groups. They will be slightly steadier.

### 5. Faster bank counts

- One grouped query feeds the Library summary, topic count and bank totals. It groups by subject, subtopic, linked topic
  and hidden flag, because the three count differently: bank totals include hidden questions, and the topic count uses
  the linked topic's name first. Every number must equal today's. The score curve keeps its own query from part 2.
- Keep it for 30 minutes instead of 5. Question edits already clear it, except bulk approval, which is fixed here
  (found while planning).
- "Refresh counts" clears it for real, for admins only, then reloads the numbers on screen. Use it after changing
  questions directly in the database.

### 6. Small fixes

- The ability chart loads the newest 120 study days and shows them oldest first.
- A blank means the same everywhere: an empty answer. The server treats a Gauntlet blank like a mock blank when it saves
  it, so it is no longer graded as a wrong answer.
- Blanks no longer affect topic mastery or review cards. The rebuild in `masteryRollups.js` follows the same rule.
- Mock, battle and Gauntlet scores, history, accuracy and the answered count don't change: a blank is still wrong on the
  paper.
- Review cards already made from blanks stay. Removing them changes live data, so it would be a separate request.

### 7. PDF viewer upgrade

Move `pdfjs-dist` from 5 to 6, which closes a serious advisory about opening a harmful PDF. It is a major version, so
it goes last and alone. The browser tests for handouts, My files and PDF extraction must pass.

## Order and rollout

Seven pull requests, in the order above. Each is deployed and checked before the next one is merged.

| # | Pull request | Check after deploy | To undo |
|---|---|---|---|
| 1 | Security updates | Sign-in, one page per tab, a battle lobby | Revert |
| 2 | Forecast (after the owner's yes) | Three learners match the preview table | Revert. Old history shows again |
| 3 | Tidy the sync code | Nothing visible changes | Revert |
| 4 | Lighter syncing | Saves carry several answers. Totals match after a session | Revert. Queued answers still send |
| 5 | Faster bank counts | Counts match the database | Revert |
| 6 | Small fixes | Chart ends on today | Revert |
| 7 | PDF viewer upgrade | Open a handout and an uploaded PDF | Revert |

## Testing

- **Test first:** every bug gets a test that fails before its fix.
- **Forecast:** the grouped estimate equals the current one. A subject with no answers projects 55 to 65%. Repeats don't
  move it. Two loads give the same numbers. Rankings and placement ability estimates are identical before and after.
- **Sync:** 9 answers wait and the 10th sends. Also covered: the 5-minute limit, leaving the screen, hiding the app, a
  failed send, two sessions in one queue, an old queue without session details, and a session across midnight.
- **Both versions:** a new app with an old server, and an old app with a new server.
- **Blanks:** a mock, a battle and a Gauntlet blank all leave ability, mastery and review cards alone, and still score as
  wrong.
- **Counts:** all three match today's queries, with hidden questions and linked topics in the test data.
- **Card:** phone width (375 px), light and dark themes, and the automatic accessibility checks.

## Staying on the free tiers

| Limit | Now | Advice |
|---|---|---|
| Server CPU (0.1) | About 15 database steps per answer | Part 4 cuts this about tenfold. This is what lets the class grow from tens to hundreds |
| Database size (500 MB) | 230 MB, up 41 MB in six days of imports | Run the existing `history:archive` script. Edit history alone is 107 MB. It deletes rows, so it needs the owner's go-ahead |
| Requests per learner (300 per 15 minutes) | Can be reached in fast practice | Part 4 removes the pressure. Leave the limit as it is |
| One server | Caches live in memory | Fine for hundreds. A second server would need a shared cache: see `SCALING.md` |

## Risks

- **Mostly Math data.** ESAS and EE have few answers (376 over 14 days in the check), and there the old scale scored
  slightly better (0.679 against 0.688). Recheck once those subjects have 1,000 first tries.
- **Some learners will see a lower pass chance.** The preview lets the owner decide what to tell them first.
- **Held answers reach other devices up to 5 minutes later.** Leaving practice or hiding the app sends them at once.

## Left to the builder

File and function names not given here, how the holding state is stored, how to split `telemetryService.js` within
section 3, and test layout.

## How it gets built

- **Plan:** `superpowers:writing-plans`, one plan covering the seven pull requests.
- **Build:** test-driven, one pull request at a time, since parts 3 and 4 share files.
- **Review:** a fresh reviewer on every pull request, with the deepest review on parts 2 and 4.
- **Interface check:** `ui-ux-pro-max` checklist for the forecast card.
- **Live checks:** Supabase read-only, and Vercel for deployment status.

## Decisions made while writing

1. Only the forecast changes method. Rankings keeps its difficulty scale, so nobody's rank moves.
2. Pass chance history restarts instead of being recalculated, which would mean rewriting live rows.
3. Practice saves every 10 answers or 5 minutes.
4. Blanks still count as wrong in mock, battle and Gauntlet scores, but not as evidence of ability or mastery.
5. The Gauntlet blank is fixed where answers are saved, so Rankings follows it too. No recorded answer changes.
6. One label covers every subject without counted answers.
7. The accuracy targets inform the owner's yes. They don't replace it.
8. The PDF viewer upgrade is separate because it is a major version.
