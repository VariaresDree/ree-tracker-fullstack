# Project rules for Claude

REE.ai (REE Tracker): a review app for the Philippine Registered Electrical Engineer board exam. An npm workspace:

| Folder | What it is |
|---|---|
| `ree-tracker/` | The app: React 19, Vite, Tailwind, Zustand. An installable PWA on Vercel |
| `ree-tracker-backend/` | The API: Express 5, Prisma, Socket.IO, on one free Render instance |
| `packages/shared/` | `@ree/shared`: rules both sides must agree on (scoring, subjects, Manila dates, units) |

Supabase Postgres holds all the data. Firebase is for sign-in and push only: no Firestore.

## CRITICAL REPOSITORY RULE: FEATURES.md maintenance

Whenever a task adds, changes or removes a feature, update `FEATURES.md` in the same commit, so it describes the app as it
now is. Rewrite the entry that covers the feature; don't add a second one that contradicts it.

`FEATURES.md` is about 475 KB. Never read it whole: `grep -n` for the feature, then read those lines.

## Before you start

- **What's next, and what's owed:** `docs/NEXT_STEPS.md`. `docs/archive/` is history, never instructions.
- **A fresh worktree has no `node_modules`** and silently borrows the main checkout's older copy, which looks like broken
  tests. Run `npm ci` at the root, then `npx prisma generate` in `ree-tracker-backend`.
- **Dev servers:** `.claude/launch.json`. After changing `packages/shared`, restart Vite with `--force`.

## Checks

Run what your change touches while you work, and all of it before a pull request. From the root:

```bash
export DATABASE_URL=postgresql://localhost:5432/dummy VITE_BACKEND_URL=http://localhost:5000   # placeholders
npm run test --workspace=ree-tracker                 # about 90 s; add "-- src/features/today" for one folder
npm run test --workspace=ree-tracker-backend
npm run lint:ratchet --workspace=ree-tracker         # stays at 0 errors
npm run build --workspace=ree-tracker
npm run check:bundle --workspace=ree-tracker         # first download, 700 kB at most (96% used)
npm run check:sw --workspace=ree-tracker
npm run audit:all --workspace=ree-tracker-backend    # SQL, route sign-in checks, committed secrets
```

- **Test files:** `*.test.jsx` run in a simulated browser. `*.test.js` run in plain node; one that needs `localStorage` or
  `document` starts with `// @vitest-environment jsdom`.
- **Signed-in E2E** (`ree-tracker/e2e-authed/`) runs in CI. Before changing words on a screen, grep there for them.

## Rules that prevent real damage

- **The repository is public.** Never commit handout text, module packs, keys, or a learner's details.
- **Production:** reads only, unless the owner says yes to that write. The owner merges pull requests.
- **Don't search Supabase's logs for routine checks.** Every search counts against a monthly allowance (Log Query) shared with
  the owner's other project. Errors are in the `AppError` table. If only the logs can answer, ask for one source and the
  shortest time that could hold it, once.
- **Database changes only add,** as a migration made with `prisma migrate diff`. Never `db push` to production, and never run
  `migrate:taxonomy` there.
- **Days are Manila days:** `todayManila()` from `@ree/shared`, never the UTC date.
- **New screens load when opened** (`React.lazy`). Don't name a lazy library in `manualChunks`: that puts it in the first
  download.
- **On Windows,** never give two files names that differ only in case (`topicResults.js` beside `TopicResults.jsx`).

## Agent skills

- **Issue tracker:** GitHub Issues, through `gh`. See `docs/agents/issue-tracker.md`.
- **Triage labels:** the five defaults. See `docs/agents/triage-labels.md`.
- **Domain docs:** decisions are in `docs/decisions/`. See `docs/agents/domain.md`.
- **Turning a handout into a module pack:** `docs/agents/cloud-module-session.md`.
