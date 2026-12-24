# One set of titles, buttons and empty screens: design

E5 of the approved [rewards and look plan](2026-12-24-achievements-rewards-and-look.md), with B3, B5 and E1 of the
[list before it](2026-12-23-library-admin-settings-and-speed.md). It rests on a look at all 36 screens side by side, empty, at 390 px.

## What the look found

- **Section titles:** Library's eight sections opened eight ways. Notebook and Bookmarks had a title and a line, Lessons a small bold
  title, Handouts, My files and Quizzes a loose line, Units and tools and Formula cards nothing. Admin had the same mix.
- **Empty screens** took about 260 px of a phone, more than half of it blank. Two offered a button that couldn't do anything or was
  already on the screen, two said the same thing twice, and one was a loose line of text.
- **Headings** inside cards came in six sizes and weights for the same job.
- **Buttons were already one set.** What is still written by hand is list rows, small icon buttons and chips, as it should be.

## The set

- **Every section in Library and Admin opens the same way:** its title, one line on what it's for, and its main button on the right
  (under them on a phone), with `<SectionHeader>`. Exams and Progress lead with a card that does something, and stay as they are.
- **A trail shows only once there's somewhere to go back to.** At the top of Lessons and Formula cards it repeated the title.
- **An empty screen is short:** `<EmptyState>` loses about 80 px, and says one thing with at most one button, never one that's already on
  the screen. Where a drop zone is the way to start, the drop zone is the empty screen, with one line under it.
- **A heading takes its level's style** (`.text-h1`, `.text-h2`, `.text-h3`). A list's group label is the one other style.
- **A test keeps it so** (`layoutGuards.test.js`).

## Left out, and why

- **The Question bank overview's four colours.** The owner asked for it back as it was.
- **Lesson pages and print sheets** have type of their own, made for reading and paper.
