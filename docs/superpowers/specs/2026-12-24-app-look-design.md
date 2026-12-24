# Backgrounds, card styles and themes: design

Phase 4 of the approved [plan](2026-12-24-achievements-rewards-and-look.md): E1 to E4 and F2. E5 (one set of titles, buttons and empty
screens) touches every page, so it gets its own pull request.

## Settings › Look

- **Theme:** a small picture of a screen in that theme's own colours, instead of three dots, in three groups: Dark, Light and
  Colourful. Three new ones, free to all: **Slate** (calm grey-blue), **Grid dusk** (navy and orange) and **High contrast** (black
  on white with strong lines, for daylight and tired eyes).
- **Background:** the theme's own pattern, or any of seventeen. Thirteen are what the themes use now; four are new: Phasors,
  Transmission lines, Capiz windows and Formulas. (The plan listed Topographic and Paper as new; both were already there.)
- **Strength:** Off, Soft or Clear. Clear is today's level and Soft is half of it. Measured first: ten of the thirteen themes have
  no room for a stronger pattern before small text on the page falls under 4.5:1, so there is no stronger setting.
- **Card style:** Standard, Flat (solid, no shadow), Outlined (the page's colour and a firm line) or Glass (more see-through), seen
  at once on the page you're on. Glass goes as far as each theme allows; Cyberpunk, Sakura and Math allow almost none, and the choice says so. High contrast shows no pattern at all.

## Admin › Learners › Badges

How many learners hold each badge, at each level, with the ones nobody holds first to see: those may need to be easier.

## How it works

- **Kept on the device,** as the theme is, and through a sign-out: one entry, `ree-look`, with the pattern, strength and card style.
  The script in `index.html` applies it before the first paint. Plain, from before, becomes Off.
- **The pattern's own CSS is in that entry,** so the list of patterns loads with the picker and adds nothing to the first download.
- **The colours stay the theme's.** A pattern is a shape painted in the theme's ink at the theme's strength, so the contrast tests
  that hold for a theme hold for every pattern on it. They now also cover each theme's Glass limit.
