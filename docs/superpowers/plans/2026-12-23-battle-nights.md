# Battle nights: build plan

**Spec:** [`2026-12-23-battle-nights-design.md`](../specs/2026-12-23-battle-nights-design.md), approved by the owner on 2026-12-23. Built in one session, one pull request.

## Constraints

- The migration only adds. Every new table has row-level security.
- Tests first. `FEATURES.md` in the same commit as the code.
- The first download stays under 700,000 bytes: every new screen is lazy, and `@ree/shared/battleNights` is imported by path, never from `client.js`.
- Nothing depends on push.

## Names

| Where | What |
|---|---|
| `packages/shared/src/battleNights.js` | `LOBBY_OPENS_MS`, `NIGHT_WAIT_MS` (10 min each), `NIGHT_MIN_PLAYERS` (3), `nightStart(night, now)`, `followingStart(night, start)`, `firstSunday(now)` |
| Prisma | `BattleNight`, `BattleNightSignup`, `Battle.nightId`, `Battle.scheduledFor`, unique together |
| `services/battleNights.js` | `listNights`, `getNight`, `signUp`, `enterNight`, `saveNight`, `removeNight`, `NightError` |
| `routes/battleNightRoutes.js` | `/api/battles/nights`: `GET /`, `GET /:id`, `POST /:id/signup`, `POST /:id/enter`; admin `POST /`, `PUT /:id`, `DELETE /:id` |
| `services/battleLifecycle.js` | `launchBattle` (moved from the socket), `nightTick`, `nightPayload`, `timingPayload`; `late` on a participant |
| `ree-tracker/src/features/battle-nights/` | `nightsApi`, `nightTime`, `useNight(s)`, `NightCard`, `TodayNight`, `NightsPanel`, `NextNight`, `shareNight` |
| Page | `pages/BattleNight.jsx` at `/battle-night/:id` |

## Tasks

1. **Date rules and database.** Shared date sums with tests; schema and migration; the real-database test (unique per date, sign-ups go with the account and the night).
2. **Nights service and routes.** Phases, sign-up, two people entering at once, last week's questions avoided, admin-only changes, 409 while open or running, no questions before the start.
3. **Lobby.** Starts by itself with three; waits and calls off; a restart in the lobby and at the start time; a late joiner's time, place and unchanged rating; nobody starts early; 40 players.
4. **Screens.** Card, Today, Exams › Battles, night page, lobby countdown, results, and the form (Host form plus date, time, weekly, Mixed).
5. **Browser check, full suites, `FEATURES.md`, pull request.**

## Easy to get wrong

- A restart at the start time: the first three back must not leave the others late, so a start after the scheduled time waits 10 seconds for the rest.
- The third player at the last second of the wait still gets a battle.
- A row made by a failed first save must not make an on-time player look late: the join time is kept in memory and written with it.
- A rematch of a 20-question mix must draw 20, not 100.
- A one-off night that is over disappears from Today; a weekly one moves to the next date.
