# The Library's front page: design

Phase 3 of the approved [list](2026-12-23-library-admin-settings-and-speed.md): B1, B2 and B4.

**Why:** the Library has eight sections in one sliding row. A phone shows three and a half of them, so Units and tools, the Notebook
and Bookmarks are out of sight, and nothing says what is new, what is due or where you stopped. Finding one formula, handout or tool
means knowing which section it is in.

## What changes

- **The Library opens on a front page:**
  1. **One search** over handouts, lessons, formula cards, units and tools, your notes and your files. Results are grouped, and each
     opens the thing itself.
  2. **Carry on:** the handout you last opened and the lesson you left, on this device. Nothing shows when there is neither.
  3. **All eight sections,** in three groups, each with one fact, then **New handouts** since you last looked, up to three:

     | Read | Look up | Yours |
     |---|---|---|
     | Handouts: "240 files, 3 new" | Formula cards: "8 due for review" | My files: "4 on this device" |
     | Lessons: "12 of 214 subtopics read" | Units and tools: "Convert, calculate, look up" | Quizzes: "2 on this device" |
     | | | Notebook: "3 notes, and your mistakes" |
     | | | Bookmarks: "18 questions" |

- **The row of sections stays,** in the owner's order, with **All** first: the front page, one tap from anywhere.
- **Handouts mark what's new** since your last visit, with those first under **New since your last visit**.

## What stays

Every link: `?tab=` and the older `/materials`, `?tab=links`, `?material=` and `?folder=` addresses open the same screens. Only
`/library` alone changes; it opened Handouts.

## How

- `GET /api/user/library`: counts and the 20 newest handouts, one small answer in place of six lists. Kept on the device, so the page
  shows at once and works offline.
- What is on this device (files, quizzes, the last handout and lesson) is read there.
- The search's data loads on the first letter typed, not when the page opens.
- "New" is by this device: anything added after the newest handout you had seen there.

## Approaches

- **One summary (picked), or each section's own list.** Six requests, the handouts' and cards' lists among them, only to show eight
  numbers.
- **Keep the row of eight (picked), or only a group's, as in Admin.** Learners move between sections more than an
  admin does, and the order was the owner's choice.

## Left for later

B3 (the same top on every section) and B5 (smaller empty screens), with the look phase, which redraws both.
