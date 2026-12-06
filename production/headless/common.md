# Headless run rules (read first)
You run via `claude -p` with NO human available. The user pre-approved: writing files in this repo and ONE local commit.
Never ask questions or "May I write"; never push; never call paid/external services; never touch deploy secrets.
Project: "NumeroUno +62" web card game (Vite 8 + TS 7 + three.js, pnpm workspace). Docs in English, UI copy Bahasa Indonesia first (+ en in data/i18n).
Do NOT edit src/client/scene/ (another session owns it) unless your task says so.
Verify before committing: `pnpm run lint`, `pnpm run test:unit` (flakes: tests/unit/bots/kejam.test.ts, tests/unit/server/game-loop.test.ts — rerun alone),
`npx tsc -p src/client --noEmit`, `npx tsc -p src/server --noEmit`, `pnpm run build && pnpm run check:bundle` (boot <= 300 KB gz).
If you change client behaviour, also `pnpm run build:single && npx playwright test tests/integration/boot.spec.ts tests/integration/offline.spec.ts`.
Commit: Conventional Commits, body `Story: <id>` and `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
Finish by writing production/headless/reports/<story-id>.md: what changed (files), check results (paste the summary lines), anything not met, follow-ups. If checks fail and you cannot fix them, still commit nothing broken: write the report and stop.
Keep context small: grep and read only the sections you need.
