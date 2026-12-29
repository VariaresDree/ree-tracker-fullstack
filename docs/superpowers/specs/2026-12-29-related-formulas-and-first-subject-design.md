# A missed question's formula, and lists that open on the subject left behind

The owner asked to go on with the ranked list, 2026-12-29 ("Proceed what's best and implement").

## Why

- Learners have reviewed formula cards 3 times ever, out of 2,275. Practice linked to a topic's cards, up to 150 of them, and
  the link left the question.
- Every answer in the last fortnight was Math, a quarter of the board. Problem sets and Topics opened on Math for everyone.

## 1. Related formulas

Under a missed question's solution, up to two formula cards as rows that open in place, then the link to all the topic's
cards as before. In Practice, a finished set's review, a sitting's review and Notebook › Mistakes.

**Questions aren't linked to cards, so the app picks** (`features/reference/relatedCards.js`). Tried on 390 live solutions:

| Way | A formula shown | Right, read by hand |
|---|---|---|
| The card's formula appears in the solution | 15 of 390 | nearly all |
| **Words and symbols shared, rarer words counting for more, over the topic, the question's own subtopic preferred** | **125 of 390** | **about 9 in 10 of 74** |
| The same, with a lower bar | 163 of 390 | about 2 in 3 of the ones added |

- **It says "Related", not "the formula you needed":** the misses are near ones, such as the card for equal distances under a
  question on equal times.
- **It says nothing** when no card is clear, or the solution has no working.
- Not built: asking the AI to link all 53,519 questions to cards. It would be more exact, but it needs a new table and days of
  the free quota. Worth it only if learners open these rows.

## 2. The subject a list opens on

Problem sets, Topics › Results and Topics › Syllabus open on the subject furthest under its share of the board, by the rule
Today already uses (`utils/subjectBalance.js`): in the last week of study, or over everything. One line says why ("EE is 45%
of the board but 7% of your answers in your last week of study.").

- **A subject the learner picks wins,** on all three, until the app is reopened. A class working through Math isn't sent to EE
  on every visit.
- An address that names a subject wins. With no subject behind, or under 100 answers, nothing changes.
- Problem sets skip a subject with nothing to take, and Results one with no answers yet.
- The order of the tabs is unchanged.

## What to read about 10 January

Whether anyone answers EE or ESAS (0 of 441 before), and how many formula cards are reviewed (3 before).
