# M1-E4-S08 i18n scaffold: signoff

- AC: `id` default + `en`; string table keyed by card type IDs; no hardcoded user-facing strings in client; language switch works.
- Tables: `data/i18n/id.json`, `data/i18n/en.json` (182 keys each, key parity enforced by `tests/unit/client/i18n.test.ts`).
- Evidence (portrait 430x932, `lang: en` in saved settings):
  - `settings-en-portrait.png`: Language field reads "English", menu labels translated.
  - `custom-en-portrait.png`: knob enums and defaults translated ("Until playable", "Redraw").
  - `custom-en-cards-portrait.png`: card-type rows labelled by catalog type (Draw 2, Wild Draw 4, ...).
- Verified: vitest (566 passed), lint boundaries ok, `pnpm build`, `pnpm build:single`, `pnpm test:e2e` (4 passed; default `id` keeps "Ronde selesai").
- Open: English copy is a draft for translator/writer review; no native-speaker review yet. Live HUD language switch is not verified in a screenshot.
