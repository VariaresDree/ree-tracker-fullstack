# Phase 2: the Progress page (2026-12-22)

Part of the [approved list](2026-12-22-improvement-list-and-phases.md), items B1 to B6. App only; no server or database change, and no new requests.

## What changes

**Five tabs (B1):** Overview, Topics, Weak spots, Habits, Study plan.

- Topics has a switch: **Results**, **Syllabus**, **Sets**. Weak spots has one: **What to fix**, **Confidence**.
- Old links (`?tab=syllabus`, `?tab=confidence`) land in the right place, with their subject, topic and list.
- On a phone, page tabs lose their icons and some padding, on every page that has them, so more names fit.

**Overview (B2)** opens with the forecast: how far you are from the pass mark in words, the projected average, the chance of passing, each subject, and one button for the subject with the most to gain. "On track" shows only when passing is likely, and a subject under the 50% floor is named first. Then the totals, smaller. Then the ability trend and the journey.

**Topics (B3):** one line a topic, with a bar and the 70% line drawn on it.

- The number is **how often you're right lately**, the one the pass mark can be compared with. It showed mastery (54%) and, under it, the same thing as answers right (60%). It is an estimate, and the page says so.
- **Most to gain on the board first:** points short of 70%, times the items PRC gives the topic. A count shared by several topics is split evenly. Topics PRC doesn't itemise come after the rest.
- Two more views: All time (lowest first) and Speed (slowest first, against the subject's board pace).
- A tap opens a small sheet: the figures, **Practise**, **Read the lesson** and **Formula cards**.

**Weak spots:** the two drills, then the three recommended fixes, then blind spots and time sinks side by side where there's room.

**Confidence (B5):** two bars, "When you were sure" and "When you weren't", each split into right and wrong with percentages and counts, and a drill for the blind spots.

**Habits (B4):** the last 12 weeks as a small grid, beside a month at a normal size. Study time and best hours sit side by side on a wide screen.

**One look (B6):** the cards on these tabs share one header, loading and error style.

## Approaches

- **A switch inside a tab (picked),** or one long page per tab. Topics and Syllabus together would be about 4,600 px on a phone.
- **Order by board items (picked),** or lowest score first. Lowest first can lead with a topic worth no items.

## Limits

Everything still shows; nothing folds. The first download stays under 700,000 bytes. Checked at 375 px and desktop, dark and light. `FEATURES.md` changes in the same pull request.
