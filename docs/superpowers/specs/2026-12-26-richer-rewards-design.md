# Richer rewards: design

Asked for on 2026-12-26: more achievements, milestones, frames, banners, pictures, titles and badges, "a much better, detailed, and
interesting design". In the [art direction](../../design/rewards/README.md).

**What the figures say** (2026-12-26, totals only): 2 of 34 learners hold a badge and nobody wears anything, though 21 have answered
enough to have earned some. The first rewards were hard to see and slow to come. So more pieces, but also: one in the first session,
every badge says what it brings, and one road that adds everything up.

## The road (milestones)

Ten stops from a town gate to a summit, painted across the top of Progress › Achievements. **Every badge level is a step**, whatever it
was for, so ESAS, a lesson and a battle all move you along. Stops at 1, 3, 6, 10, 15, 22, 30, 40, 52 and 66 steps, and each brings
something to wear. It is a badge like the others (`road`), with ten levels, drawn as a kilometre marker.

## New badges

| Badge | Counts | Copper | Silver | Gold | Superconductor |
|---|---|---|---|---|---|
| Questions answered | answers in all | 50 | 500 | 2,500 | 10,000 |
| Hard ones | different questions marked hard, right | 5 | 25 | 100 | 400 |
| Topics explored | different topics answered in | 5 | 15 | 30 | 45 |
| Lessons read | subtopics marked read | 5 | 25 | 100 | 250 |
| Formula cards | different cards reviewed | 5 | 25 | 100 | 300 |
| Focus hours | hours on the focus timer | 1 | 5 | 25 | 100 |
| Battles won | first place against someone who answered | 1 | 5 | 15 | 40 |

Single ones: **First spark** (a first right answer), **Triple point** (five right in each subject in one day), **Full marks** (a session of
ten or more, all right), **Full length** (a mock board of 100), **New heights** (your best mock beaten by five points), **Early bird**
(three mornings before 7), **Date circled** (a board exam date set). From the reviewer: **Most improved**, **Never absent**.

Left out: anything for studying late at night, for buying, or for how long someone has had an account.

## New pieces

- **Badges redrawn.** Each group has its own shape: Skill a cut hexagon, Habit a sun, Exams a crest, Together a star with pennants. The
  highest level of each has its own colours, where all twelve looked alike.
- **31 frames:** three free (Sampaguita, Brass, Chalk line; there were none), six that grow with a badge (Clockwork, Library, Voyager,
  Plume, Bakunawa, Comet), and Origami, Prism, Daybreak and Summit.
- **14 banners, 14 pictures** (seven people, seven animals and folk creatures), **56 titles.** Every level of every badge brings something.
- **Titles sit on a plate** whose metal says how hard it was.

## The screens

- **Achievements:** the road first, then Next up, then the badges. A badge opens: its four levels side by side, when each was reached,
  what each brings, and a button that goes and does it.
- **Your profile:** each kind says how many are yours, with yours first. Five badges on display instead of three.

## Rules

- Counted on the server from records there already are. No change to the database.
- No id is reused, no level already reached is lost, and no piece already free starts to cost anything.
- Looks only: nothing here changes a score, rank, review or forecast.
- Each picture loads only where it shows, and the list with the screens that use it. The first download grows by about 1 kB, of style rules.
- Everything is our own drawing. Philippine subjects (bakunawa, sarimanok, kalaw, parol, sampaguita) come from folklore and nature, not
  from any game.

## Approaches

- **The road as a badge with ten levels (picked).** The rules that check what someone may wear already work.
- **Points and a shop.** Turned down: a second currency to explain, and it pays for quantity.
- **New pictures only.** Turned down: nobody wears the 75 pieces there are.
