# Release checklist — NumeroUno +62 (M4-E5-S01)

Tick every box on the release commit. A skipped item needs a written reason in the release notes.

## 1. Legal / trademark (risk R3)
- [ ] `pnpm run check:legal` passes on a fresh `pnpm build` (no whole-word "UNO", no "mattel" in `src/`, `data/`, `assets/`, `dist/`, `dist-single/`). It runs in CI (`.github/workflows/tests.yml`).
- [ ] Manual look at store/marketing copy, page title, manifest, share cards, OG tags: original name and art only.
- [ ] Card art, icons, sounds and fonts: licence recorded in `docs/licenses/`; nothing copied from another game.
- [ ] Human legal re-check of the name "NumeroUno +62" and the card look against the genre owner's marks (not automatable; owner sign-off: ______).
- [ ] Rules text and docs that cite official sheets live in `docs/research/` only, not in shipped files.

## 2. Privacy / data rights (PDP Law, GDPR basics)
- [ ] Privacy policy opens from Settings in Bahasa Indonesia and English (`privacy.*` in `data/i18n/`).
- [ ] **Contact email placeholder in `privacy.p5` (id + en) replaced with a real address.**
- [ ] Profile screen: "Download data (JSON)" downloads the file; "Delete account" erases the account and signs out.
- [ ] Production check of `GET /api/account/export` and `POST /api/account/delete` with a throwaway account.
- [ ] `DATABASE_URL=… pnpm run test:unit` run once against real Postgres so `tests/integration/account.db.test.ts` is not skipped.
- [ ] Backup retention matches the policy text (erased accounts leave backups within the rotation window; see `docs/ops/`).
- [ ] SMTP provider and Google OAuth consent screen list the same contact and link the privacy policy.

## 3. Build and quality gates
- [ ] `pnpm run lint`, `pnpm run test:unit`, `npx tsc -p src/client --noEmit`, `npx tsc -p src/server --noEmit` green.
- [ ] `pnpm run build && pnpm run check:bundle`: boot <= 300 KB gz.
- [ ] `pnpm run build:single` then Playwright `boot.spec.ts` and `offline.spec.ts` green; full `pnpm test` green in CI.
- [ ] Screenshots of the touched screens (Settings with privacy open, Profile with data section) retained in `production/qa/evidence/`.

## 4. Security and ops
- [ ] Production secrets set (JWT secret, SMTP, Google OAuth); none in the repo.
- [ ] Rate limits and abuse flags active; `/metrics` reachable by the monitoring sidecar only.
- [ ] Backup + restore drill done within the last 30 days (`docs/ops/`).
- [ ] HTTPS and HSTS on the public host; session cookie `Secure; HttpOnly; SameSite=Lax`.

## 5. Release day
- [ ] Version bumped, changelog written (`/write-changelog`), tag created.
- [ ] Deploy per `docs/deploy.md`; smoke-check the live URL: boot, offline match, online room, sign-in.
- [ ] Rollback path confirmed (previous image/tag).
- [ ] Support contact monitored; patch notes posted.
