# Profile page, frames, banners and titles: design

Phase 2 of the approved [plan](2026-12-24-achievements-rewards-and-look.md): C and D1, and the profile card part of D3, so what a
learner picks is seen by others from the first day. In the [art direction](../../design/rewards/README.md).

## The page

`/profile`, opened from your name in the sidebar and from the phone's account menu. Settings gets its own button beside the name.

- **Your card on top** (beside the choices on a wide screen, where it stays in view): banner, framed picture, name, title, school,
  exam month, bio, overall place, and up to three badges.
- **Customize** under it: Frame, Banner, Picture, Title, Badges. A tap tries it on the card at once. **Save** keeps every change
  in one go; **Undo** puts the card back.
- **What isn't earned can be tried on too.** It says what earns it and how far off it is, and Save waits until it is earned.
- The name, bio and school stay in Settings, one tap away.

## What there is, and what earns it

Free for everyone: no frame, four banners (Grid, Waves, Circuit, Stars), the title "Reviewee", five of the nine new pictures, and
everything there was before.

| Reward | Earned by |
|---|---|
| Frame Mathematics, Electricity, Lantern, Laurel, Parol: four each | Each level of Mathematics, EE, Days in a row, Mock boards, Battle nights |
| Frame Chemistry, Fluid mechanics, Mechanics, Thermodynamics: one each, fully drawn | ESAS: Copper, Silver, Gold, Superconductor in turn |
| Banner Morning on the terraces | Days studied, Copper |
| Banner The observatory | Mathematics, Silver |
| Banner The floating laboratory | ESAS, Copper |
| Banner Lantern night | Battle nights, Copper |
| Pictures: Stormcaller, Firekeeper, Navigator, Eagle | EE, ESAS, Put right, Mock boards: Copper |
| Twelve titles | One badge each (`@ree/shared/rewards`) |

ESAS and EE pay soonest, because the board weighs them 75% and they get 9% of the answers.

## How it works

- **One list, both sides:** `packages/shared/src/rewards.js` says what exists and what each needs. An id is stored, so none is reused.
- **Four columns on the learner:** `frame`, `banner`, `title`, `shownBadges`. The picture stays in `avatar`, as `art:<id>`.
- **The server decides.** `PUT /api/user/profile` checks each pick against the badges kept, and refuses one not earned.
- **Once earned, kept:** a pick stays when a number drops. Delete all analytics takes the badges, so it takes the picks that needed them.
- **Scores stay private:** badges show to others only when their owner puts them on display.
- **Pictures load where they show,** from `public/rewards/`, outside the first download and the offline shell.

## Left for the next pull requests

Six more painted banners and nine more pictures; frames on the Leaderboard and in battle rooms; the new-badge card.
