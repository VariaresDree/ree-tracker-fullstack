# Five improvements from the 2026-12-25 audit

Approved by the owner on 2026-12-25 ("Go"). It rests on running the app with made-up data at phone and desktop sizes, with the
server working, failing, and with a new account. Each is its own pull request.

| # | What was found | What changes |
|---|---|---|
| 1 | A question of ordinary length shows 1 of its 4 choices on a 390 × 667 phone, none on 360 × 640. Answering pulls the choices up 89 px. One early tap keeps the confidence warning lit for the rest of the session | A running Practice session hides a phone's two bars, as an exam does. The topic and the actions share a row. The confidence row stays once answered. The warning goes with its question |
| 2 | Any change makes each device fetch about 180 of the 486 stored files again (about 950 kB): a file's name depends on the names of the files it imports. `main` had 64 merges in 14 days | Vite's `build.chunkImportMap`: a file keeps its name unless its own code changes. A one-line change is then 4 files, 25 kB |
| 3 | When Today asks about an exam date that isn't a board day, Start is off a 360 × 640 screen | The question goes under "Up next", and the header takes fewer lines on a phone |
| 4 | Exams › Gauntlet reads the saved stats and never asks for them: on a device where Today hasn't loaded, it stays on its skeleton for good | It asks for its own, with Try again when that fails |
| 5 | On a phone, Weak spots' labels break in two and cut the topic's name; Assigned has six rows of filters above the first set. Both repeat the main button's colour down the page | The label goes above the topic. The filters take fewer rows, none removed. One main button a screen |

## Approaches weighed

- **1.** Smaller type, or the confidence row under the choices, would also save room. The first hurts reading; the second was turned
  down before, since a pick commits the answer. The bars are the largest thing on the screen that a question doesn't need.
- **2.** Storing fewer files for offline use was the other way. It gives up offline screens to save less, and every change would still
  reach most of what is left. The setting is marked experimental in Vite; it can be turned off in one line, and browsers without
  import maps (before Safari 16.4 and Chrome 89) are older than the ones Tailwind 4 already needs.

## Not in it

The Admin screens, themes other than the default, and real iPhones or Android phones weren't looked at.
