# Battle, while you wait: plan

**Goal:** places about 2 s after the last player finishes, something useful to do while waiting, and a bar that says when
the places are ready.

**Spec:** `docs/superpowers/specs/2026-12-29-battle-while-you-wait-design.md`

## Constraints

- Scoring, ratings, time limits and who may see a key stay as they are. No database change.
- 36 players finishing together: every place within about 5 s at the live database's distance (200 ms a query).
- One filled button per screen, theme colours, the house components. First download at most 700 kB.

## Review focus

1. **The server restarts between the places and the statistics:** the sitting is still saved.
2. **"Review your answers" opened before the sitting is saved:** it opens, after a short wait, not "Sitting not found".
3. **A learner resets their statistics just after a battle:** the battle must not come back.
4. **The learner leaves the results screen while others play:** the bar still finds them, on any screen but never over a
   running exam or Practice question they're answering.
5. **A key corrected since the battle was made:** the score still uses the corrected key.

## Tasks

### 1. Server: places first

- `services/telemetryService.js`: `gradeAttempts({ userId, attempts, sessionId, mode })` split out of `recordAttempts`, so
  both grade the same way.
- `services/battle/sittings.js` (new): `recordSitting({ battleId, userId, answers, finishedAt, assignedExamId })`, four at a
  time, one per player at once, then `sitting-saved` to the room; `ensureSitting(battleId, userId)`; `recordMissingSittings()`.
- `services/battle/finish.js`: grade, write the finished row, mark finished; then the sitting, not waited for.
- `services/battleLifecycle.js`: the sweep also runs `recordMissingSittings`. `services/sittingReview.js`: `ensureSitting`
  before "not found". `services/retryInBackground.js` goes: the sweep replaces it, and survives a restart.
- Tests: places go out while the recording hangs; a failed or lost recording is picked up; a reset one is not; a corrected
  key counts; the review waits for the sitting.

### 2. Screen: who is still answering, and one button

- `features/board-simulator/BattleWait.jsx` (new): the counts, the names still answering, the latest time, and the button.
- `SimulatorDiagnostics.jsx`: uses it while the places are out; badges and fresh figures wait for `sitting-saved`.

### 3. A bar on any screen

- `store/battleWait.js` (new): the battle this device is waiting on. `components/BattleReadyBar.jsx` (new), loaded only
  when there is one: listens on the battle's socket, and asks when the app comes back to the front.

### 4. Rehearse and check

- 36 players through the delay proxy, all submitting within a second; then every check in `CLAUDE.md`.
