# Module packs: a handout into the app, from any device

A **module pack** is one JSON file holding a review module's questions (each with its key and a worked explanation in the app's layout) and the assigned sets made from them, such as its test and its practice set. The owner imports it in **Admin › Assigned exams › Import pack** by link, file or pasted text. The app checks it first with a dry run, then writes everything in one request (`POST /api/admin/assigned-exams/import-pack`, `ree-tracker-backend/src/services/modulePack.js`).

This page is the recipe a session (usually a cloud session the owner starts from a phone) follows to turn a module into a pack.

## The format

```json
{
  "format": "ree-module-pack/1",
  "subject": "Mathematics",
  "topic": "Algebra",
  "source": "coach-g-cg2026a",
  "publish": true,
  "questions": [
    {
      "ref": 1,
      "text": "Solve for $w$: $3x - 2y + w = 11$, $x + 5y - 2w = -9$, $2x + y - 3w = -6$.",
      "options": ["1", "2", "3", "4"],
      "answer": "C",
      "explanation": "**Key idea:** Three linear equations in three unknowns: eliminate one variable from two pairs, then check all three.\n\n**Solution:**\n1. **Eliminate $w$.** Twice the first plus the second: $7x + y = 13$.\n2. **Eliminate $w$ again.** Three times the first plus the third: $11x - 5y = 27$.\n3. **Solve the pair.** $x = 2$, $y = -1$, then $w = 11 - 3(2) + 2(-1) = 3$.\n\n**Answer:** 3\n\n**Remember:** Check the values in all three equations before you choose.",
      "type": "calculation"
    }
  ],
  "sets": [
    { "title": "Algebra - Test (MATH) CG2024A", "kind": "exam", "timeLimitMins": 90, "items": [1, 2, 3] },
    { "title": "Algebra - Practice Problems (MATH) CG2024A", "kind": "practice-set", "timeLimitMins": 588, "items": [51, 52] }
  ]
}
```

**Pack fields:**
- `subject`: `Mathematics`, `ESAS` or `EE`.
- `topic`: a topic of that subject's syllabus, as the app names it, such as `Algebra`, `Trigonometry`, `Analytic Geometry` or `Electric Circuits 1`. An unknown topic is refused and the refusal names it. A question can carry its own `topic` for an odd item from another topic of the same subject.
- `source`: lowercase letters, digits and dashes. It is stored on each new question, so the module's questions can be found later.
- `publish`: whether the sets go live at once (the import screen can still change it).
- `figures`: optional, the pack's pictures by name. See [Pictures](#pictures).
- `updateExplanations`: optional. When `true`, a question already in the bank gets the pack's explanation, but only where the bank's key is the pack's key (otherwise the pack is refused). The old text is kept in the question's history. Use it to re-do a live module's explanations: a pack with `"sets": []` and this flag only replaces explanations.

**Question fields:**
- `ref`: the handout's item number. It must be unique in the pack.
- `options`: 2 to 6 choices, in the handout's order, all different.
- `answer`: the key, as the choice's text or its letter (`A` to `F`). When a choice is itself a letter (`C`, `2C`, `2C/3`), the explanation's `**Answer:**` line settles which one is meant; giving the choice's full text is clearest.
- `explanation`: required, in the app's layout (see [Explanations](#explanations)). Its `**Answer:**` line must give the key.
- `type`: `calculation` (the default) or `conceptual`.
- `difficulty`: optional, 1 to 3.
- `id`: optional, the bank question this item is. Give it for every item taken from the bank (Topic Checks, explanation packs). The import then uses that exact question; without it, the import matches the text and takes the **oldest** live question with that stem, which may not be the copy a set holds. The id must exist and its question's text must match `text` (ignoring spaces, case and `$`), or the pack is refused.
- `inBank`: optional, `true` for an item copied from the bank without its `id`. The import is refused, naming the item, when the bank has no such question or has other choices or another key for it now. Always give it when the explanation is only a stand-in: without it, a question the bank corrected since the copy was taken goes live again with its old key (2026-12-28).
- `subtopic`: optional, a subtopic of the item's topic as Admin › Syllabus names it (case and outer spaces don't matter). A new question is tagged with it; a bank question (by `id` or by its text) gets it only if it has no subtopic yet, and a different tag already on it stays, with a warning. A name the topic doesn't have refuses the pack. Give it on every item: results by subtopic read these tags.

**Set fields:**
- `kind`: `exam`, `quiz`, `problem-set` or `practice-set`. The set's section sets it in the end (a practice section's sets are practice sets, Quizzes' are quizzes, the rest exams).
- `section`: optional, where the set sits in both lists (2026-12-11): a section of Admin › Assigned exams › Sections, by name (case and spaces don't matter): `Preboard`, `Weekly Exam`, `Refresher`, `Test or Evaluation`, `Practice Problems`, `Quizzes` or `Topic Check`, or one the owner added. A name that isn't there refuses the pack, listing the sections; the offline checker only warns on a name outside the seven defaults. Left out, the title decides: "Topic Check", "Preboard", "Weekly"/"Week n", "Refresher", "Practice Problems"/"Terms" (or `practice-set`), "Quiz" (or `quiz`), else Test or Evaluation.
- `topic`: optional, the set's syllabus topic: a topic of the pack's subject as Admin › Syllabus names it, or `"Whole subject"` for a set that covers the whole subject (a preboard, a weekly exam). Left out, the topic most items of the pack's sets with the same "`<Name> - `" title prefix share, so a handout's sets stay together (Fault Analysis's Test and Practice Problems both go under Power System Analysis).
- `order`: optional, the set's place among the sets of its section and topic (0 first). Left out, 0; sets with the same place go by series and title. The owner can rearrange them later in Admin › Assigned exams (a card's More › Arrange).
- `replace`: optional. `true` means a set with this `title` already exists and its items, time, kind and (when given) description become the pack's. It keeps its id, title, status and learners' sittings. Without it, a title that exists refuses the pack; with it, a title that doesn't exist does.
- `timeLimitMins`: 1 to 1440.
- `items`: refs, 1 to 1,000 per set, in the order learners get them.

A pack holds up to 1,000 questions and 12 sets.

**What the server does:**
- **Reuses questions:** an item with an `id` is that question. Otherwise a question whose text is already live, compared ignoring spaces, case and `$`, is reused rather than copied when its choices and key match the pack's too (ignoring spaces, case, `$` and `\(`/`\)`, and the order of the choices), so importing a pack twice adds nothing twice. Every bank copy of that text is looked at, not only the oldest (2026-12-17). A copy in the pack's subject is taken before another subject's, and the set goes under the subject most of its questions have. With no such match, a question of the pack's subject with the same choices and key that asks the same thing in other words is reused too (2026-12-27, `engine/repeats.js`), and the preview names the wording it uses. With no match at all the pack's version is added as a new question. Explanation packs (`updateExplanations`) never match other words; they fall back to the oldest copy, and are refused where its key differs.
- **Handles repeats:** a repeat is the same text, choices and key. Inside the pack it points at its first copy, and so does an item that asks an earlier one in other words; inside one set it is left out once, and the preview says "145 of 149 items" and which. Until 2026-12-17 the text alone made a repeat, so a paper with several "Which of the following statements is FALSE?" lost all but one of them.
- **Sent twice:** a set already there with the pack's title and the same items in the same order is that set (2026-12-27): the preview says `already` with its status, nothing is copied, and a draft is published when the pack asks for it. So an import whose reply was lost can be sent again.
- **All or nothing:** any problem refuses the whole pack, and every problem is listed. Problems are a key that is no choice, an explanation out of the app's layout or whose `**Answer:**` line doesn't give the key, two identical choices, an unmatched `$`, an unknown topic, a set naming a missing item, a set title that already exists with other items, or (with `updateExplanations`) a bank key that differs from the pack's.

## Pictures

An item can show a picture in its text, a choice or its explanation (2026-12-17). Put the file in the pack's `figures` as base64, and name it where it belongs:

```json
{
  "figures": { "item-12": "data:image/png;base64,iVBORw0KG…" },
  "questions": [{ "ref": 12, "text": "Find the current after 0.5 s.\n\n![Series RL circuit: 12 V source, 4 Ω resistor, 2 H coil](figure:item-12)", "…": "…" }]
}
```

- **The description** in `[…]` is required. It is read aloud, and shown if the picture doesn't load. Give the values the picture shows, but not the answer. No `[ ] ( ) $` inside it.
- **The file** is a PNG, WebP or JPEG, 300 KB at most. Crop to the figure alone and scale to about 1,000 pixels wide; WebP or PNG line art is then 5 to 60 KB. A pack is 2 MB at most in all, so split a paper with more than about 30 pictures.
- **When to use one:** when the figure carries what the item needs. If a sentence says the same ("a 4 Ω resistor in series with a 2 H coil"), write the sentence.
- **A picture as a choice** works: put the same `![…](figure:…)` in the choice and in the explanation's `**Answer:**` line, and give the key by its letter.
- **On import** the app saves each picture once and swaps the name for its address (`/figures/…`), so importing twice still matches. Copying an item back out of the bank keeps its address, and needs no `figures`.
- The checker and the server refuse an unreadable file, a name that isn't in the pack, a picture with no description and a link to another site.

## Explanations

Learners read the explanation right after they answer, so it has to teach, not just confirm. Write it in the layout every explanation in the app uses (`EXPLANATION_RULES` in `ree-tracker/src/services/aiPrompts.js`; the app shows each part under its own label and folds "Why the others are wrong"). Put a blank line between parts (`\n\n` inside the JSON string).

**A calculation item:**
- `**Key idea:**` one sentence on the principle or setup that solves it. Required.
- `**Given:**` and `**Find:**` the values with units, and what is asked. Use them when the item has several values.
- `**Solution:**` numbered steps, each starting with a short bold label saying what it does (`1. **Find the line current.**`), then the formula, the numbers and the result with its unit. Required.
- `**Answer:**` the key, written as the choice reads. Required, and checked: it must give the key.
- `**Why the others are wrong:**` the mistake behind each wrong choice, when you can tell.
- `**Remember:**` one line to carry into the exam.

**A conceptual item:** `**Key idea:**`, then `**Why:**` (two to four sentences) instead of the solution, then `**Answer:**`, and the optional parts above.

**Rules:**
- Short sentences and plain words; no paragraph longer than three sentences.
- Only the finished solution: no false starts or "wait, let me recheck".
- Name a wrong choice by its content ("the 2.4 kA choice"), never by its letter: the app shuffles the choices.
- When the handout's choice is rounded differently from your result, say so in the solution ("The choice rounds it to 5.46").

The checker and the server refuse an explanation with no Key idea, no Solution or Why, or an Answer line that doesn't give the key.

## How to write one

1. **Read the whole handout first.** Scanned PDFs are images, so read them a few pages at a time. If there is an ANSWER KEY file, read it too: the key comes from there.
2. **Transcribe faithfully:** the handout's numbering, wording and choice order. Fix only plain typos, such as a garbled exponent, a unit that contradicts the choices, or a question that asks nothing. Every fix goes on the change list (step 6).
3. **Solve every item** and write its explanation as [Explanations](#explanations) says: Key idea, numbered Solution steps, and an Answer line that is the key.
   - When your answer differs from the official key, check twice. Keep the official key unless the question as printed cannot give it, and put each change on the change list.
   - With no official key, your solution is the key. Mark items you are unsure of on the change list.
4. **Write the math in LaTeX** between `$…$`.
   - A literal dollar sign is `\$` (in JSON, `\\$`). A stray `$` refuses the pack.
   - Pesos are `₱`.
   - Fractions: `\frac{a}{b}`. Roots: `\sqrt{…}`. Degrees: `^\circ`.
5. **Make the sets the owner's way:**
   - **Test:** items 1–50 (the handout's "TEST YOURSELF"), `kind: "exam"`, the handout's time (usually 90 min).
   - **Practice set:** the rest, `kind: "practice-set"`, at 2 minutes an item. A set holds at most 300 items, so split a longer remainder into "Practice Problems 1" and "Practice Problems 2".
   - **Titles:** `<Module> - Test (<SUBJ>) CG2024A` and `<Module> - Practice Problems (<SUBJ>) CG2024A`, with SUBJ being MATH, ESAS or EE. A handout in parts names the part, as in `Analytic Geometry 2 - Test (MATH) CG2024A`.
   - **Review center code:** every title ends in its center's code, `<center letters><year><center letter>`: Coach G `CG2024A`, Powerline `P<year>L` (`P2026L`; it read `PSept2026L` until 2026-12-26), Dreamforce `D<year>F`, Multivector `M<year>V` (two preboards in one year are Preboard 1 and Preboard 2, in date order), Undergrounds `U<year>G`, OpenSource `O<year>S`, ACES `A<year>C`, Excel `E<year>X`. The app reads the center and season from it (`features/assigned-exams/source.js`; a new center is one line in `CENTERS`). Sets made in Admin with no review center carry no code.
   - **Module name follows the syllabus:** use the syllabus topic the set sits under, or a part of it ("Three-Phase Circuits", "Transformers", "DC Machine") when one topic holds several handouts. Never name a set after another syllabus topic, and use the syllabus spelling (Electromagnetism, Electrical System & Illumination Design). A handout that reaches other topics keeps its main topic's name; the app lists the rest under the row ("Covers …").
   - **Powerline handouts:** `<Module> - Review Problems (<SUBJ>) P2026L` (`kind: "practice-set"`, section **Practice Problems**) and `<Module> - Supplementary Problems (<SUBJ>) P2026L` (`kind: "exam"`, section **Test or Evaluation**), at the board's pace for the subject (Math 3, ESAS 2.4, EE 3.6 min an item). When a second syllabus topic is about a quarter of a handout or more, it gets its own pair of sets; otherwise the handout stays whole under its main topic.
   - **Order:** sets keep this order for every learner, and learners can also take any set untimed as practice.
   - **Section and topic:** a handout's Test and Practice Problems need neither (the title and the items place them). A **preboard** names both: `"section": "Preboard", "topic": "Whole subject"`, `kind: "exam"`, the paper's time (or the board's pace), titled `<Subject> Preboard <n> (MATH|ESAS|EE) CG2024A`, with each item's own `topic` so results break down by topic. A replaced set (`"replace": true`) keeps its place unless the pack names a section or topic.
6. **Check the pack** with `node ree-tracker-backend/scripts/check-module-pack.js <pack.json>`. It runs the same checks the server does apart from the database ones, so fix everything it reports.
7. **Hand it over without making it public.** The repository is public, so never commit a pack or any handout content to it.
   - Create a **secret gist** (`gh gist create --secret pack.json`) and give the owner its **Raw** link. They paste it in Import pack › Pack link.
   - If the gist can't be made, give the file as a download, or paste it if it is small. A cloud session bound to this repository can't make gists: it writes the pack in its scratchpad (never inside the repository) and sends the file; the owner picks it in Import pack › Pack file. `.gitignore` refuses `*.pack.json`, `packs/` and `.coachg/` as a second guard. (The Coach G Algebra items committed in `dfc65a5` were removed from the tree on 2026-12-01; older commits still hold them, since the owner chose not to rewrite history.)
   - Alongside the link, give the change list: the items whose key differs from the official key and why, every wording fix, any repeats, and any item you are unsure of.
8. **The owner imports it** in Admin › Assigned exams › Import pack. The preview shows new versus reused questions and the sets; Import writes them. No password or token is ever shared with a session.
   - **Several packs** (2026-12-17): put the `.json` files in one `.zip`, or pick them all at once. Import pack checks each, then imports them together and publishes the sets in one go.

## Topic Check sets from the bank

A syllabus topic with no handout still gets a set: a **Topic Check** made from questions already in the bank. The pack is written the same way, with three differences.

- **The text is the bank's, character for character, with its `id`.** Copy `id`, `text`, `options` and `answer` from the bank row. The `id` makes the import use that exact question: the bank holds some duplicate stems, and matching the text alone picks the oldest copy, not necessarily the one a set uses.
- **`updateExplanations: true`.** Each item's explanation is the bank's when it already teaches in the layout, or a rewrite when it doesn't; a rewrite replaces the bank's text (the old one goes to the question's history). The server refuses the pack when any key differs from the bank's, so solve every item again first: an item whose key is wrong or doubtful leaves the set and goes on the change list with its question id, for the owner to fix in Proofread or the question editor.
- **The set:** 50 items covering **every subtopic of the topic at least twice** (2026-12-08), with a mix of difficulty, `kind: "exam"`, at the board's pace for the subject (Math 3 min, ESAS 2.4 min, EE 3.6 min an item). Each item carries its `subtopic`. A subtopic the bank can't cover gets new questions written for it (source `topic-check-2026`), each solved and explained like any pack item. Title: `<Topic> - Topic Check (<SUBJ>)`, such as `Power System Protection - Topic Check (EE)`. A topic that already has a Topic Check gets `"replace": true`, so the same set is brought up to date.

One pack can hold a subject's Topic Checks (up to 12 sets); each question names its own `topic`.

## What's done, and what's waiting

**Duplicate stems (2026-12-02):** the bank holds some questions twice with the same stem. The import matched the oldest copy, while 22 set items use a newer one, so two explanation packs were refused. Those 22 rows got their explanations directly (`QuestionVersion` via `dup-fix-2026-12-02`), and packs now carry the bank `id` (see Question fields) so it can't recur.

**Older copies standing in for the handout (2026-12-04):** 15 Calculus 1 items and 3 Geometry & Complex items matched the text of older bank questions (`external_ai`, 2026-11-15), so the import reused those rows with their own choices and short explanations. The 18 rows now hold the handout version (`QuestionVersion` via `reuse-fix-2026-12-04`, explanations PENDING; keys unchanged, no attempts), and the import no longer reuses a question whose choices differ.

**Topic Checks (2026-12-01):** packs built from the bank and handed to the owner as files, not yet imported. Mathematics: Advanced Engineering Mathematics, Vector Analysis, Math in the Modern World (50 each). ESAS: nine topics at 50 plus Quantities (20). EE: Distribution, Apparatus, Electronics, Feedback Control, Industrial Electronics, Instrumentation (50 each), Communications (43), Power System Protection (24), Quantities (30). Every key was re-solved; items with doubtful keys were left out and listed for the owner (EE Laws had 26 such items: its bank needs verified questions).

**Topic Checks (2026-12-08):** rebuilt for all 50 topics (Math 15, ESAS 17, EE 18), 50 items each, every subtopic at least twice, as six packs: three `-new` (28 sets) and three `-update` (the 22 sets above, replaced in place; needs the `replace` support from commit 076aabd). Handed over as files; all 50 are live (checked 2026-12-16).

The owner's handouts are in `Downloads/COACH G PRACTICE SOLVE (MATH ESAS EE)` on the owner's computer, with an ANSWER KEY and a SOLUTION file for most modules. A cloud session needs them uploaded.

**Status 2026-12-16 (read-only check):** every pack listed below as handed over is imported and published: 134 sets, including 8 preboards and Math Weekly Exams 1 and 2. Only `P2026L Math 01 Evaluation Exam` is unpublished, held back by the owner. Still to come: ESAS Preboard 1, and the ESAS and EE weekly exams (in the owner's content session).

| Subject | Live as test + practice | Waiting (handout files) |
|---|---|---|
| Math | Trigonometry, Analytic Geometry 1, Analytic Geometry 2, Algebra (explanations re-done in the layout on 2026-12-01; the owner imports that pack). Geometry & Complex: packs handed over 2026-12-02, the Test (1–50) and Practice Problems 1 (51–167), then Practice Problems 2 (168–250; item 224 left out, its vectors aren't printed). Calculus 1: pack handed over 2026-12-02, Test (1–50, 90 min) and Practice Problems (51–200); key of item 148 corrected to 20, items 1, 34, 161 and 175 rebuilt so the printed numbers give the key (listed for the owner). Calculus 2: two packs handed over 2026-12-04, Integral Calculus 1 (Test 1, Practice Problems 1; 165 items) and Integral Calculus 2 (Test 2, Practice Problems 2; 109 items, 51–110 solved here with no official key). Also live (not Coach G): D2026F Quiz No.1 and P2026L Math 01 Evaluation Exam (Powerline Set B, 100 items, 5 h; item 77 restored 2026-12-05). Differential Equations: pack handed over 2026-12-05, Test (1–50, 90 min) and Practice Problems (51–180, 260 min); keys of 75 and 78 corrected to D. Engineering Data Analysis: pack handed over 2026-12-05, Test (1–50, 90 min) and Practice Problems (51–210, 320 min; 51–210 solved here with no official key). Numerical Methods: pack handed over 2026-12-06, Test (1–50, 90 min) and Practice Problems (51–103, 106 min). Preboards (section Preboard, Whole subject, 5 h each): packs handed over 2026-12-11, Math Preboard 1 (100 items), Math Preboard 2 (100) and Math Final Preboard (100; Aug 17 2024 paper); all three live 2026-12-11. Weekly exams (section Weekly Exam, Whole subject, 5 h each): Math Weekly Exam 1 and 2 packs handed over 2026-12-16 (100 items each) | Later Math weekly exams, as the owner sends them |
| ESAS | Engineering Economy (pack handed over 2026-12-06: Test, Practice Problems, Terms); Mechanics 1, 2 (packs handed over 2026-12-06); Chemistry, Computers & PEC (pack handed over 2026-12-06); Physics 1 (pack handed over 2026-12-08); Physics 2 (pack handed over 2026-12-08); Strength of Materials (pack handed over 2026-12-09); Thermodynamics (pack handed over 2026-12-09); Fluid Mechanics (pack handed over 2026-12-09); ESAS Preboard 2 and ESAS Final Preboard (packs handed over 2026-12-11) | ESAS Preboard 1 (no file yet) |
| EE | DC Circuits (live); Electrostatics (live); Electromagnetics (live); AC Single Phase (live); AC 3-Phase (live); Transient & LC (live); DC Machine (live); Transformer 1, 2 (live; under Electrical Apparatus & Devices since 2026-12-10); Synchronous Machine (live); Induction Motor (live); Power Plant & Illumination (live); Transmission Line (live); Fault Analysis (pack handed over 2026-12-10); EE Preboard 2 (live, 360 min); EE Final Preboard, EE Preboard 1 (packs handed over 2026-12-16) | none |
