# Achievements, rewards and the app's look: the plan

Asked for on 2026-12-24: achievements in their own Progress tab, many more of them, badges, avatar frames, banners and other
rewards shown on the Leaderboard and on profiles, a good default for everyone, and a better look: themes, cards, textures, backgrounds.

**State: approved 2026-12-24.** The owner then set the style:
ornate, anime-inspired, across all the subjects. The [art direction and first samples](../../design/rewards/README.md) are what every piece is held to. Each phase gets a short design and its own pull request, as before.

## What is there now

- **Five milestones,** at the bottom of Progress › Overview. They are worked out again on each visit, so one can disappear when
  its figure drops, and nothing says when it was reached.
- **Pictures:** 24 drawn pictures, 8 colours or a learner's own photo. No frame, banner or title. Leaderboard, battle rooms and the
  profile card already show the picture, so a frame has a place to go.
- **Look:** 13 themes, each with one fixed background texture. The only choice is textured or plain. One card style.

## What the figures say (totals only, read 2026-12-24)

| Measure, of the 22 who have answered | Middle learner | Top quarter | Most |
|---|---|---|---|
| Days studied | 4 to 5 | 11 | 24 |
| Longest run of days | 2 | 3 | 14 |
| Answers | 300 | 650 | |
| EE answers | 1 or 2 | | |
| ESAS answers | 2 | | |

- "Seven days in a row" is out of most learners' reach today, and "thirty" is out of everyone's. First badges must come within days.
- EE is 45% of the board and almost nobody practises it. Badges are a fair way to point there.

## What the research says

- Game elements help learning by a small amount, and the effect on motivation is less steady
  ([Sailer and Homner, 2019](https://link.springer.com/article/10.1007/s10648-019-09498-w)).
- Rewards people work *for* can lower their own interest; feedback that says "you got better" raises it
  ([Deci, Koestner and Ryan, 1999](https://pubmed.ncbi.nlm.nih.gov/10589297/)). So a badge names a skill or a habit, and its
  reward is looks only.
- Duolingo had its badges buried in the profile and moved them out, with easy first ones and personal records beside them
  ([their post](https://blog.duolingo.com/achievement-badges)).
- Moving decorations on other people's profiles draw complaints. Ours stand still, except one, which stops with the phone's
  reduced-motion setting.

## Rules

1. **Nothing anyone has now gets locked.** Every theme, picture and colour stays free. Rewards are new things.
2. **Once earned, kept.** A missed day or a bad week takes nothing away.
3. **Right answers count, not answers.** Tapping through questions earns nothing.
4. **Looks only.** No reward changes a score, a rank, a review or what can be studied. Nothing is for sale.
5. **Scores stay private** (the owner's rule). A badge about a passed mock shows to others only if its owner puts it on display.
6. **The server decides** what is earned, from records it already has, so it can't be faked and a new phone shows the same.
7. **No interruptions.** A new badge is a card at the end of a session, never over a question.

## A. Achievements tab

A sixth tab in Progress: **Achievements**.

| # | Improvement | Size |
|---|---|---|
| A1 | **Next up:** the three badges closest to being earned, each with a bar and one tap to do it ("EE Copper: 7 more right answers") | M |
| A2 | **All badges,** in four groups, each with its level, its date, and what the next level needs. Earned ones first | M |
| A3 | **Your records:** best run of days, most right answers in a day, best mock, longest win run in battles | S |
| A4 | **The certificate** moves here from Overview. Overview keeps one line: the latest badge and the next one | S |

## B. Badges

Four levels, named for what carries current: **Copper, Silver, Gold, Superconductor.** Twelve families with levels:

| Group | Badge | Copper | Silver | Gold | Superconductor |
|---|---|---|---|---|---|
| Skill | Mathematics, right answers | 25 | 150 | 600 | 2,000 |
| Skill | ESAS, right answers | 25 | 150 | 600 | 2,000 |
| Skill | EE, right answers | 25 | 150 | 600 | 2,000 |
| Skill | Topics mastered | 1 | 5 | 15 | 30 |
| Habit | Days studied, in all | 3 | 10 | 30 | 100 |
| Habit | Days in a row | 3 | 7 | 14 | 30 |
| Habit | Balanced weeks: all three subjects in one week | 1 | 4 | 10 | 20 |
| Habit | Reviews cleared, by day | 3 | 10 | 30 | 100 |
| Exams | Mock boards finished | 1 | 5 | 15 | 30 |
| Exams | Assigned sets finished | 1 | 5 | 20 | 60 |
| Together | Battles finished | 1 | 5 | 20 | 50 |
| Together | Battle nights joined | 1 | 3 | 8 | 20 |

And single ones: **Placed** (placement test), **Pass mark** (a mock at 70% with no subject under 50%), **Comeback** (studied again
after a week away), **Good eye** (a question you reported was fixed), **First lesson**, **Whole topic** (every subtopic read).

On today's figures most active learners would have two to four on the first day, earned from what they've already done.

## C. Rewards

Everyone starts with a **standard set:** a plain ring, four banners (Grid, Waves, Circuit, Stars), the title "Reviewee" and every
picture there is now. Badges add to it:

| Reward | How many | Earned by |
|---|---|---|
| **Frames** around the picture | 9, most with 4 levels | By field: Mathematics, Thermodynamics, Fluid mechanics, Chemistry, Mechanics, Electricity. By habit: days in a row, mock boards, battle nights. A frame grows more ornate with each level |
| **Banners** behind the profile | 10 more | Painted places: morning on the terraces, the observatory, the floating laboratory, lantern night, and six to come, by field |
| **Pictures** | 18 more | Six young engineers and three companions so far, and nine to come. Half are free to everyone from the start |
| **Titles** under the name | 12 | "Circuit solver", "All-rounder", "Night champion", "Gold in EE"... |
| **Badges on display** | up to 3 | The learner picks which |

Drawn for the app as vector files, so they match and stay sharp. The ones measured take 4 to 6 kB to download for a frame and 7 to 12 for a banner. None joins the first
download, which is at 98.7% of its limit.

## D. Where they show

| # | Improvement | Size |
|---|---|---|
| D1 | **Your profile page:** banner, framed picture, name, title, badges on display, records and overall place, with **Customize** beside them. Opened from your name in the sidebar and the phone's menu. What isn't earned yet shows with what earns it | L |
| D2 | **Leaderboard:** the frame and one badge on each row; the first three get their banner behind them | M |
| D3 | **Others' profile card and battle rooms:** the banner across the top, the frame, the title and up to three badges | M |
| D4 | **New badge card** at the end of a session, with **Use it now** for the reward | S |

## E. The app's look

| # | Improvement | Size |
|---|---|---|
| E1 | **Background apart from theme:** pick any of the nine textures, plus four new ones (Phasors, Transmission lines, Topographic, Paper), with a strength of off, soft or clear | M |
| E2 | **Card style:** Standard, Flat, Outlined or Glass, seen on a small sample before choosing | M |
| E3 | **Theme picker as small previews** of a real screen, not three dots; grouped as Dark, Light and Colourful | S |
| E4 | **Three new themes,** free to all: **Slate** (calm grey-blue), **Grid dusk** (navy and orange), **High contrast** (for bright daylight and weak eyesight) | M |
| E5 | **One set of titles, buttons and empty screens,** colour only where it means something (E1 and E2 of the earlier list) | M |

Every combination is held to the same reading contrast by the tests that check the themes now.

## F. For the owner

| # | Improvement | Size |
|---|---|---|
| F1 | **Give a badge by hand** from Admin › Learners, such as "Battle night champion" or "Class of April 2027" | S |
| F2 | **See how many hold each badge,** so ones nobody reaches can be made easier | S |

## Order

| Phase | What | Why there |
|---|---|---|
| 1 | Achievements tab and badges (A, B) | Everything else hangs on what is earned. Adds one table |
| 2 | Frames, banners, titles and your profile page (C, D1) | The part learners will play with |
| 3 | Leaderboard, profile cards, battle rooms, the new-badge card (D2 to D4), F1 | Shown to others once there is something to show |
| 4 | Backgrounds, card styles, themes (E), F2 | Stands alone; can move earlier |

**Where it sits in the queue:** after Library's front page, which is next in the approved list, and before the speed items and the
moving drawings.

## Left out, and why

- **Points, coins and a shop:** they make studying a way to buy things, which is the kind of reward the research warns about.
- **Losing badges or leagues you drop out of:** the class has been quiet, and losing things drives people away.
- **Pictures or banners learners upload as frames:** more to moderate. Their own photo already works.

## How we'll know

Six weeks after phase 1, compared with the figures above: days studied by the middle learner, EE's share of answers, and how many
have changed anything on their profile.
