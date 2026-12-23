# Profiles and pictures, part 1: design

Phase 4 of the approved [improvement list](2026-12-22-improvement-list-and-phases.md): E1, E2 and E6. Learners' own photos, the admin page for them and Report (E3 to E5) are part 2.

## What a learner gets

- **Account › Your profile** (was "Your name"): picture, name, a bio of up to 160 characters, school or review center, and a switch to show the month of their exam. **See what others see** opens the same card others get.
- **Pictures:** 24 drawn for the app, or their initial on one of 8 colours. New accounts keep the initial.
- **The card** opens from anyone in Rankings, the podium, a battle lobby or battle results: picture, name, bio, school, exam month if shown, and the figures Rankings already shows.

## Rules

- **What others can see:** picture, name, bio, school, and the overall place. **The exam month is off until the learner turns it on:** the date was private when they gave it.
- **Never sent:** email, the sign-in photo, the exam's full date, whether they're synced.
- Bio and school are one line of plain text. A link in one isn't clickable.
- **An admin can clear a bio and school** from the card, so none goes up without a way to take it down.
- A picture never breaks a list: if the read fails, or a file is missing, the initial shows.

## How

- `User` gains `avatar`, `bio`, `school` and `showExam` (additive migration). `avatar` is `pic:<id>` or `tint:<id>`, checked against the list in `@ree/shared/profile`; null is the plain initial.
- `services/people.js` keeps each learner's picture in memory, so lists and battle rooms add at most one query, and a change shows at once.
- `GET /api/people/:id` is the card. `DELETE /api/people/:id/words` is the admin's.
- Pictures are SVG files in `public/avatars/`, kept for offline with the app. They are not in the first download.

## Approaches

- **A card (picked), or a page of its own.** Rankings already opens a sheet for a learner; a page would be a second place for the same facts.
- **Pictures with the list (picked), or fetched after it.** Fetched after, every list would flash initials first.
- **SVG files (picked), or drawn in code.** In code they would sit in the first download, which has 12 kB of room.
