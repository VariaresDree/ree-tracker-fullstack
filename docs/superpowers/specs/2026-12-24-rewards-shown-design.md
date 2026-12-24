# Rewards where others see them, and the new-badge card: design

Phase 3 of the approved [plan](2026-12-24-achievements-rewards-and-look.md): D2, the battle rooms of D3, D4 and F1. The profile card
part of D3 came with [phase 2](2026-12-24-profile-page-and-rewards-design.md).

## Where they show

- **Leaderboard:** the frame round each picture, and the first badge on display beside it (not on a phone, where the row has no room;
  the card a tap opens has it). The first three stand on their banner.
- **Battle rooms and results:** the frame.

## A new badge, at the end of a session

A card on the results screen of a practice session, a mock board, the Gauntlet and a battle, just under the score. Never over a
question.

- Up to three new badges: the picture, its name and level, and what it unlocks, with **Use it now**. A picture is
  tried on in the profile page instead: it would replace the learner's own photo for good. Showing them clears their New mark.
- More than three (a first visit): one line, their pictures, and **See them** in Achievements, where the marks are cleared as before.
- It waits until the session's answers are saved, since badges are counted from them. Offline, it doesn't show.

## A badge from the reviewer

Admin › Learners › a learner's card: four badges that can only be given, **Night champion**, **Top of the class**, **Helping hand** and
**Board passer**. Given or taken back with one tap. Two bring a title: "Night champion" and "Registered Electrical Engineer". They
show in Achievements under "From your reviewer", only to those who hold one, and Delete all analytics leaves them: no answer earned them.

## How it works

- **One copy in memory** of what each learner wears (picture, frame, banner, first badge on display), as pictures had: a list reads
  only learners it hasn't seen, and any change marks that learner's copy to be read again (`services/looks.js`).
- **No new columns or tables.** A given badge is a `UserBadge` row whose id starts with `given-`.
- Nothing joins the first download: the Leaderboard, battles and results screens all load when opened.

## Left for the next pull request

Six more banners and nine more pictures.
