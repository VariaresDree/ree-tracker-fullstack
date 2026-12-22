# Improvement list and phases (2026-12-22)

**Status:** approved by the owner on 2026-12-22, with two decisions: learners' photos need no approval (an admin can remove one afterwards), and the ready-made pictures are drawn for the app. Each phase gets a short design, then its own pull request.

**From the owner's request:** improve Progress and its tabs; make Lessons and Units and tools interactive, with better references; find out whether the app can hold pictures; profiles and bios that learners can see, with pictures an admin controls; a better sidebar and top bar; replace the green "online" circle; move sync into settings. Battle nights are queued.

How it was checked: the code on `main` (`92cd9e38`), the live pages at 375 px and 1440 px signed in as the owner, and read-only totals from the database.

## 1. How the app stands

| Part | What it is |
|---|---|
| App | React 19 and Vite, installable, works offline, Tailwind with the app's own components and colours. Hosted on Vercel |
| Server | Express 5 and Prisma, socket.io for battles. One free Render instance |
| Database | Supabase Postgres, free plan. Hourly job through pg_cron |
| Sign-in | Firebase |
| Shared rules | `@ree/shared` (scoring, units, syllabus) used by both sides |

The last round (#441, #443 to #450) is merged: a fairer forecast, grouped saving, faster Assigned, a polish pass, PDFs on older phones.

**Not checked:** any page as an ordinary learner, light theme, a real iPhone, and who opens Lessons (the app keeps no record of it).

## 2. Can it be done?

| Item | Verdict | Why |
|---|---|---|
| **Pictures in the app** | **Works now** | Questions already hold pictures: a `Figure` table, checks on type, size and dimensions, a year of caching at Vercel. 11 pictures use 183 kB |
| **Profile pictures** | **Feasible, one small database change** | At about 12 kB each, the whole class is under 1 MB. The question-picture route must **not** be reused: it is cached for a year, so a removed picture would stay visible |
| **Bios and profiles others can open** | **Feasible, same change** | Rankings already opens a sheet for each learner. The profile goes there |
| **Admin control of pictures** | **Feasible, same change** | A page of posted pictures with a Remove button |
| **Pictures in lessons** | **Feasible now** | Drawn for the app, like the lessons' figures, so they match and stay small |
| **Pictures in learners' notes** | **Later** | Feasible on the device. On the server it adds storage and moderation for little gain |
| **Interactive lessons** | **Feasible now, no new content needed to start** | All 631 subtopics have bank questions; 552 have five or more |
| **Battle nights** | **Feasible, one small database change. Queued** | Battles already survive a restart. Only a planned start time is missing |

**Storage to watch.** The database is **235 MB of 500 MB**, up from 192 MB on 16 December, mostly from importing question packs. Pictures aren't the risk: edit history alone is 110 MB. The existing `history:archive` script trims it, and deletes only what it has first saved to a file. It needs the owner's go-ahead.

## 3. The list

Size: S is under a day of building, M is one pull request, L is several.

### A. Navigation, status and fixes

| # | Change | Why | Size |
|---|---|---|---|
| A1 | **Remove the green circle** from the top bar and sidebar. When all is well, show nothing. When it isn't, show a labelled chip: "Offline", "Reconnecting", "3 waiting to sync", "1 didn't sync" | It takes a top-bar slot to say "fine", and colour alone doesn't say what it means | M |
| A2 | **Move sync and the offline pack to Account › Offline & sync,** with an on/off switch for downloading questions automatically | The page exists; the sidebar repeats it | S |
| A3 | **Sidebar:** the status card goes, giving destinations the room; counts on Practice (reviews due) and Exams (new sets); Account shows your picture and opens your profile | The bottom third of the sidebar is status and account | M |
| A4 | **Phone top bar:** the page's name replaces the logo text as you scroll; three controls instead of four | On Progress, the header, title and tabs take the first 28% of the screen | M |
| A5 | **Rankings presence:** the word "Online", not a dot | Same reason as A1. The privacy switch stays | S |
| A6 | **Fix:** the lesson Contents list shows a stray sideways scrollbar on a wide screen | Seen live | S |
| A7 | **Fix:** Weak spots says "None — your confident answers are holding up" while Confidence, on the same account, counts several blind-spot answers. Say that no topic has enough of them yet, and link the two | Two rules, one misleading sentence | S |

**One limit:** saving answers stays automatic with no off switch, since turning it off is how answers get lost.

### B. Progress

| # | Change | Why | Size |
|---|---|---|---|
| B1 | **Seven tabs become five:** Overview, Topics (with Syllabus), Weak spots (with Confidence), Habits, Study plan. Old links still work | A phone shows three of the seven; the rest are found by swiping | M |
| B2 | **Overview answers "am I on track?" first:** the forecast and the one next step, then totals, then the trend | It opens with four totals, and the forecast sits below them | M |
| B3 | **Topics as a chart you can act on:** one line each, a bar with the 70% pass mark drawn on it, sorted by points to gain on the board (gap times weight). Tap for Practise, Lesson and Cards | Each topic takes three lines, with colour doing most of the work | M |
| B4 | **Habits:** a 12-week strip and a small month instead of the full-page calendar; study time and best hours beside it | The calendar alone fills a desktop screen | M |
| B5 | **Confidence:** shares as well as counts, blind spots first, each with its drill | A count means little without "out of how many" | S |
| B6 | **Same card, chart, empty, loading and error states on every tab** | Several card styles are mixed today | S |

### C. Lessons

What's there is strong: 50 lessons, 631 subtopics, 525 drawings, 1,282 worked examples, 1,262 check questions. The trouble is how it's served: Electric Circuits 1 on a phone is **one page about 56 screens long**, and the checks only reveal an answer. Only one learner has a subtopic ticked as read.

| # | Change | Size |
|---|---|---|
| C1 | **One subtopic at a time** on a phone and desktop, with Back, Next, a step bar, and your place kept. "Whole lesson" stays for reading straight through | M |
| C2 | **Quick check:** after each subtopic, three bank questions answered and marked on the spot, with the explanation. Pass and the subtopic ticks itself | M |
| C3 | **Check yourself remembers:** after revealing, press Got it or Missed it. Missed ones come back at the end of the lesson and on Today | M |
| C4 | **Drawings you can move:** sliders on graphs, phasors and circuits (change R and watch the current). Pilot on Algebra, the most practised topic, and Electric Circuits 1; then the rest in batches | L |
| C5 | **Formulas you can use:** tap a formula for its symbols, its card, and the matching tool with the numbers filled in | M |
| C6 | **Drawings for the 144 subtopics without one,** where a picture helps | L |
| C7 | **Count lesson opens and quick checks,** as totals in Admin | S |

**A rule for C2:** quick checks tick subtopics and feed review cards, but stay out of the forecast and rankings. Questions answered right after reading would make both look too good.

### D. Units and tools

| # | Change | Size |
|---|---|---|
| D1 | **One search over everything:** units, tools, shapes, prefixes and constants. It covers units only today | S |
| D2 | **Grouped by the kind of problem** (circuits, machines, power systems, thermodynamics, fluids, mechanics, economics), with recent and pinned ones first | M |
| D3 | **Every tool the same way:** solve for the blank, a drawing that moves, the formula with your numbers in it, "Try a board problem", and copy to the calculator | M |
| D4 | **First new tools:** series and parallel RLC with resonance; motor speed and slip; transformer ratio and regulation; power-factor correction; voltage drop; compound-interest factors; ideal gas and its processes; Bernoulli, Reynolds and head loss; stress, strain and simple beams | L |
| D5 | **Calculator:** complex numbers, equation solver, nCr and nPr, base-N | M |
| D6 | **Drill mode:** quick "convert this" rounds that don't count toward progress | S |

There are eight tools today, seven of them electrical. [`UNITS_AND_TOOLS.md`](../../UNITS_AND_TOOLS.md) holds the longer list.

### E. Profiles and pictures

| # | Change | Size |
|---|---|---|
| E1 | **A profile page:** picture, name, short bio (160 characters), target exam, and optional school or review center | M |
| E2 | **Pictures to choose from:** about 24 drawn for the app in its own colours and line style (electrical symbols, machines, characters), plus a colour for the initial | M |
| E3 | **Your own photo:** cropped to a circle and shrunk on the device, which also removes the location stored in it. **It shows at once, with no approval** | M |
| E4 | **Admin › Profile pictures:** every posted photo, newest first. **Remove** puts the default picture back and tells the learner; an admin can also clear a bio | M |
| E5 | **Report** on a profile, which moves it to the top of that page | S |
| E6 | **Shown on** Rankings, the podium, battle lobbies and results, the sidebar and the phone menu. Tapping a learner opens their profile | S |

**What others can see:** picture, name, bio, target exam, school if given, and what Rankings already shows. **Never:** email, sync state, or anything the learner switched off. Sync stays private because it tells other learners nothing useful.

**How pictures are kept:** a JPEG of 192 pixels, at most 40 kB, checked by the server from its bytes, stored in its own table and held in server memory. Its address is random and kept by a browser for a day at most. A removed picture stops being served at once, though a browser that already showed it may keep its copy until then.

### F. Queued: battle nights

Not before phases 1 to 5 are stable.

- **What:** a battle set for a day and time, weekly if wanted. Today shows it with a countdown and **I'm in**.
- **Flow:** a share link for the group chat; the lobby opens 10 minutes before; it starts on time with whoever is there; the results show the next date.
- **Rules:** same questions for everyone, scored as battles are now, ranked, with at least three players. A late joiner gets the time that's left.
- **Feasibility:** a planned start time and a sign-up list in the database. Opening the lobby needs no always-on process, since the first person to arrive wakes it.
- **Risk:** it depends on a few people turning up. Alerts reach nobody yet, so "I'm in" would also offer one.
- **Why keep it in view:** battle days brought the class's busiest days, and daily use has been low since they stopped. The other phases make the app better for people who open it; this one is about getting them to.

## 4. Order

| Phase | Contents | Pull requests |
|---|---|---|
| **1. Navigation and fixes** | A1 to A7 | 1 |
| **2. Progress** | B1 to B6 | 1 or 2 |
| **3. Lessons you work through** | C1, C2, C3, C7 | 2 |
| **4. Profiles and pictures** | E1, E2, E6, then E3 to E5 | 2 |
| **5. Tools** | D1 to D3, then D4 to D6 in batches | 3 |
| **6. Moving drawings** | C4, C5, C6: pilot two topics, then batches by board weight | several |
| **Later** | Battle nights; pictures in notes | |

Phase 1 goes first because every later screen sits inside the navigation, and phase 4 needs the new account corner. If exam results matter more than looks, swap phases 2 and 3.

## 5. References

**Already used for the lessons:** Powerline handouts 1 to 29, the Coach G modules, and the textbooks named in each lesson file.

**Free to adapt with credit:** OpenStax (physics, chemistry, statistics, calculus) and Kuphaldt's *Lessons in Electric Circuits*, both CC BY. PhET's simulations are a model for the moving drawings; its site names no licence for them, so nothing is copied from it.

**From the owner, most useful first:**

1. EE Laws, Codes and Ethics: a current reviewer. About 26 bank items there were left out for doubtful keys.
2. Industrial Electronics, Electronic Communications and Feedback Control: any module with worked problems. They had no Coach G module on 1 December.
3. Recent preboard or mock sets, to choose which tools and drawings come first.

The rule stays: modules guide coverage and problem styles; the app's text, problems and drawings are its own, and no handout goes in the public repository.

## 6. Look and feel

Keep the app's colours, type and components. Across every phase:

- one main thing per screen, and one main button;
- words with every colour, and labels on every icon;
- 44 px touch targets, clear focus rings, room above the phone's bottom bar;
- short lines and small steps in place of long text;
- checked at 375 px and desktop, dark and light, and with reduced motion.

## 7. Limits

- Free plans only, no new paid service, and the first download stays under 700 kB (688 kB now). New screens load when opened.
- Database changes only add. Production writes need the owner's yes.
- Tests come first, the full checks run on each pull request, and merges wait for the owner.
- `FEATURES.md` is updated in the same pull request as each change.

## 8. How we'll know it worked

| Phase | Measure | Now |
|---|---|---|
| 1 | Top-bar controls on a phone | 4 |
| 2 | Tabs visible on a phone without swiping | 3 of 7; aim for 4 of 5 |
| 3 | Learners who have finished a subtopic | 1; aim for 10 in a month |
| 4 | Learners with a picture | 0; aim for half |
| 5 | Tools | 8; aim for 17 |

## 9. Approaches considered

- **Learners' photos: show at once and remove afterwards (the owner's pick), or approve first.** Showing at once means no waiting and no queue. The cost: a classmate may see a bad picture before an admin does.
- **Ready-made pictures: drawn for the app (the owner's pick), or a public-domain set.** DiceBear has sets free of any conditions (CC0), a fallback if drawing proves slow. Ours match the app and are only a few kB.
- **Pictures: in the database (picked), or a storage bucket.** A bucket is right past about 100 MB. At under 1 MB it adds keys, rules and another service for nothing.
- **Lessons: use the bank for quick checks (picked), or turn the 1,262 written checks into marked questions.** The bank is ready and already checked. The written ones are prose and would each need rewriting.
- **Moving drawings: extend our own (picked), or embed outside simulations.** Outside ones don't work offline or match the lessons' numbers.
