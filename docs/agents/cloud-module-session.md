# Prompt for a cloud session: one module into a pack

The owner starts a cloud session on this repository (claude.ai/code, from a phone or any browser), pastes the prompt below, and attaches the module's files. The same prompt works in a session on the owner's own computer: there, write the pack outside the repository and give its path. The session writes a module pack; the owner imports it in the app (Admin › Assigned exams › Import pack). No password or token ever goes to the session.

---

You're continuing work on REE.ai, a PRC Registered Electrical Engineer board-review app. The repository is this one: VariaresDree/ree-tracker-fullstack. Read `docs/module-packs.md` first: it is the recipe, and this prompt only adds the order of work.

**Task.** Turn the review module I attach into one module pack and hand it to me to import.

1. **Read the files I attach.** These are the module's PROBS PDF, plus its ANSWER KEY and SOLUTION files when I have them. Read every page; scanned PDFs are images, so read a few pages at a time. Tell me the subject, the topic and the item count before you start writing.
2. **Name the topic** as the app does. The live topic names (the curriculum's, such as `Electric Circuits 1` or `Calculus 1`) are listed in `ree-tracker/src/config/constants.js`; `ree-tracker-backend/src/config/prcTaxonomy.js` holds the PRC names, which resolve only where the live topic carries them as an alias. The import's dry run names any topic it doesn't know, and I'll tell you the exact name.
3. **Write the pack** as `docs/module-packs.md` says:
   - transcribe faithfully, in the handout's numbering;
   - use the official key, changing a key only when the printed question can't give it;
   - solve every item yourself, and write its explanation in the app's layout ("Explanations" in `docs/module-packs.md`): a **Key idea**, numbered **Solution** steps a learner can follow, and an **Answer** line that is the key, with the math in `$…$` and `\$` for a dollar sign;
   - make sure every key is one of the item's choices and your solution reaches it; when the handout's choice is rounded differently, say so in the solution;
   - make the sets the owner's way: the Test is items 1–50 at the handout's time, and the Practice Problems are the rest at 2 minutes an item, split in two when over 300 items;
   - title them `<Module> - Test (<MATH|ESAS|EE>) CG2024A` and `<Module> - Practice Problems (<MATH|ESAS|EE>) CG2024A`;
   - set `"publish": true` unless I say drafts.
4. **Check it.** Run `npm ci` once, then `node ree-tracker-backend/scripts/check-module-pack.js <pack.json>` until it prints `OK: ready to import.`
5. **Hand it over without making it public.** Never commit the pack or any handout text: the repository is public.
   - Make a secret gist with `gh gist create --secret <pack.json>` and give me its **Raw** link.
   - If you can't make a gist, say so and give me the file another way (a download, or the text if it's small). A cloud session whose GitHub access is bound to this repository can't make gists: write the pack outside the repository (the session's scratchpad) and send it as a file. I pick it in Import pack › File.
   - More than one pack: also give me one `.zip` with all the `.json` files. Import pack › File opens it and imports them together.
6. **Reply** with:
   - the Raw link;
   - each set's title, item count and time;
   - the change list: keys you changed from the official key and why, wording fixes, items that repeat another, and items you're unsure of.

Don't change the app's code in this session unless I ask. If something in the module doesn't fit the recipe (no answer key, a part split across files), ask me before guessing.

---

**A whole-subject paper (weekly exam, preboard, quiz set):** one set, not Test + Practice Problems. Give it `"section": "Weekly Exam"` (or `"Preboard"`, `"Quizzes"`) and `"topic": "Whole subject"`, kind `exam`, the paper's own time or else the board's sitting for the subject (Math 300 min, ESAS 240, EE 360), and a `topic` on every question so results break down by topic. Title it like `ESAS Weekly Exam 1 (ESAS) CG2024A`. Check the live list first so the title is new (`docs/module-packs.md` › Section and topic).

**When there is no answer key:** solve every item and use your solutions as the key. Put the items you are less than sure of on the change list, so I can check them against my notes.

**When a question needs its figure:** describe the figure in words in the question when that is enough to solve it. Otherwise put the picture in the pack, as "Pictures" in `docs/module-packs.md` says. If you can't get a clear picture, leave the item out and list it on the change list.

**After I import:**
- The app's preview shows the questions as new or already in the bank, and the sets with their sizes. Import writes them in one go.
- Importing the same pack twice adds nothing twice.
- A set title that already exists is refused, so to replace a set, delete the old one in the app first.
