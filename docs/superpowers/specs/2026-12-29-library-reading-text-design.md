# Library reading text: lessons and formula cards you can read on a phone

Approved by the owner 2026-12-29 ("Keep the current font").

## Why

Measured on a 375 px phone, 2026-12-29:

- Lesson text was 13.7 px, smaller than the buttons under it (14 to 16 px). A formula card's details were 11.6 px, under the
  app's own 12 px floor.
- In Algebra and Electric Circuits 1, 172 of 176 fractions inside a sentence were under 12 px, and 54 of 707 formulas were cut
  over two lines. "6 µF" could lose its unit to the next line.
- "WORKED EXAMPLE", "REMEMBER" and the like, which are what the eye looks for, were the faintest text on the page.

## Approaches

1. **The app's own font, larger and better set.** Chosen: it matches every other screen and adds no download.
2. The same, in a book font (Source Serif 4). Closer to the formulas' letters, but a fourth font to fetch.
3. A text-size button. Not built: sizes are in `rem`, so the phone's own text-size setting already moves them.

## What changes

| Text | Was (phone / computer) | Now |
|---|---|---|
| Lesson text | 13.7 / 16 px | 16 / 17 px |
| A subtopic's title, on its page | 17 / 20 px | The app's page-title style, 24 / 30 px |
| Remember, Board traps, Check yourself, an example's title | 12 px grey capitals, or 14 px | 18 px, semi-bold, sentence case |
| Worked example 1, Answer, Where, Board tip | 12 px grey capitals | 13 px, sentence case (`text-label`) |
| Formula on a sheet or card | 14 to 16 px | 18 px |
| Formula card details | 11.6 / 12.8 px, grey | 15 px, full colour |

- **Fractions in a sentence are full size** (`\displaystyle`), except in an exponent.
- **A formula moves to the next line whole** when it fits one; only one wider than the line is split.
- **A formula on its own line** is fitted to the width by the formula cards' own fitter. Added while building: at the new size
  41 of 94 ran off a phone.
- **A number keeps its unit,** and a bracket, "th" or "?" keeps its formula.
- **Formula sheet rows:** the formula leads and the name is quieter; an arrow shows a row opens on a phone too.

## What stays

The words of every lesson and card, the drawings (another branch, `claude/moving-lessons`), the look of the printed formula sheet, the
44rem reading column, question cards and explanations elsewhere in the app, and the first download.

## Plan

**Constraints:** no edit under `lessons/content`, `lessons/moves` or `lessons/figures`. Headings use the app's set
(`text-h1/h2/h3`, `text-label`). No text under 12 px. No new dependency or font.

1. **`utils/readingText.js`**, `readingText(content: string): string`. Tests: a fraction gets `\displaystyle`; `$$…$$` and `\$`
   are untouched; "6 µF" and "$x$ µF" are tied; "5 minutes" and "2 and" are not; "$n$th", "($x$" and "$x$?" are tied; Markdown
   marks (`**$x$**`, a table's pipes) are left alone; every lesson still renders with no KaTeX error.
2. **`styles/index.css`**: `--fluid-base` and `--fluid-fine` raised; a `.reading` scope for whole formulas, a larger
   `text-h3` and tables. A test reads the tokens and holds them to 16 px and 15 px on a phone.
3. **Lessons:** `LessonSection`, `TopicLesson` and `QuickCheck` take the sizes above. No new heading tags: the app allows none under `h3`.
4. **Formula cards:** `CardBody`, `QuickSheet`, `Flashcard`; `printFormulas.css` follows the label's new class.
5. **Check** at 375 and 1280 px, dark and light: no sideways spill, line length, counts of small fractions and cut formulas.

## Found while building

- 215 of 2,198 live formulas were drawn small because a `|` or `[` inside them was taken for Markdown. Fixed in `mathSegments`.
- Each formula measured and changed itself in turn, so the page was laid out again for each. They now do it together: the
  printed sheet of 145 cards took 30 s to open on a computer and takes 8 s (same machine, same minute).
- That sheet was 800 px wide on a 375 px phone. It now fits.
- Three live cards show raw code ("0\le k\le n") in a symbol's meaning or a tip. That is their stored text: a data fix, which
  needs the owner's yes.

**Watch for:** a formula wider than a phone (it must split or scroll, never spill); a table of formulas on a phone; a long
subtopic name at 24 px; the printed formula sheet unchanged; the boot screen, which shares `text-fluid-sm`.
