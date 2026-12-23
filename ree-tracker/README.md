# ree-tracker

The REE.ai web app: React 19, Vite, Tailwind and Zustand, installable and usable offline. It needs the API in
`../ree-tracker-backend`.

```bash
npm ci                                   # at the repository root, not here
cp ree-tracker/.env.example ree-tracker/.env
npm run dev --workspace=ree-tracker      # http://localhost:5173
```

Checks and project rules are in [`CLAUDE.md`](../CLAUDE.md); what the app does is in [`FEATURES.md`](../FEATURES.md).
