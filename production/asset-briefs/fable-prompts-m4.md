# Fable prompts — remaining fable-labelled stories (written 2026-12-04)

Two stories in `production/plan.md` are labelled **fable**. They run in the Claude app (model Fable) pointed at
this repo, not in the main Opus session. Paste ONE prompt per session, everything between its `---` lines.

**Fable redo of M1-E4-S01..S03 (user decision 2026-12-04):** S01 (camera/lighting), S02 (atlas + instanced cards) and
S03 (animator) were planned for Fable but ran on Opus while Fable was blocked. S02's atlas and S01's procedural warung are
replaced by the Fable-made asset pack in M1-E4-S09. Prompt A therefore also re-does the Opus look/feel of S01 (camera,
lighting, tone) and S03 (animator) and audits the S09 card material, so everything player-visible is Fable-consistent.
**Run Prompt A right after S09, before M1-E4-S04 HUD** — do not wait for M4.

**Order and preconditions (check before pasting):**
1. M1-E4-S09 (asset pack wired into the client) must be committed on `main` first — both prompts build on it.
   Check: `git log --oneline | grep M1-E4-S09` or `git log --grep "Story: M1-E4-S09"`.
2. Run prompt A (motion) and prompt B (avatars) in **separate sessions, one after the other**, not at the same time:
   both touch `src/client/scene/` (A: animator/camera; B: the avatar module S09 created).
3. The working tree must be clean (`git status`). Neither prompt pushes.

---
## Prompt A — M4-E2-S01 Motion language pass

You are the technical artist + gameplay-feel engineer for **NumeroUno +62** (browser card game, repo = the current
folder). Story **M4-E2-S01 Motion language pass** (`production/plan.md`, row M4-E2-S01). Model: Fable. Work autonomously;
when a choice is open pick legibility first, then comedy/warmth, then performance, and record it in the sign-off.
Reply to the user in Bahasa Indonesia; all files in English. Do not ask "May I write" or ask before committing this story;
DO ask before pushing, deleting history or adding a dependency.

### Read first (by section, not whole docs unless stated)
1. `CLAUDE.md`, `.claude/docs/coding-standards.md`, `production/session-state/active.md` (last 3 "Session" sections).
2. `docs/engine-reference/web/threejs.md`, `breaking-changes.md`, `current-best-practices.md` — three 0.186.1, Vite 8.3.4,
   TypeScript 7.0.2, Vitest 5 are newer than your training data. Use `THREE.Timer`, not `Clock`.
3. `design/assets/vfx-audio-cues.md` — §1 Cue Table, **§Motion Language (the spec for this story: every row, safe ranges,
   fast mode, reduced-motion equivalents, tween-library note)**, §3 Reduced-Motion Mode.
4. `design/assets/table-arenas.md` §3 Camera Positions + "Camera tuning numbers" (refit formula, k = 4.5 / 7, hold 0.7 / 0.3 s,
   elevation floor, `cam_reaction`).
5. `docs/research/reference-mainwarga62-motion.md` — observe-only reference: re-create the *feel* with our own tuning; copy no code,
   numbers or assets verbatim.
6. Code: `src/client/scene/animator.ts` (whole: MOTION, stepsFor, restingPoses, overlay, easing helpers, createAnimator),
   `src/client/scene/layout.ts`, `src/client/scene/cards.ts`, the avatar module added by M1-E4-S09 (find it in `src/client/scene/`),
   `src/client/main.ts` (render loop, URL params `play`, `orient`, `seed`, `manual`), `src/client/offline/host.ts` (OfflineEvent types),
   `tests/unit/client/animator.test.ts`, `production/qa/evidence/m1-e4-s03/playtest.md` (what S03 left out).
7. `tools/lint-boundaries.mjs` + `tests/unit/offline/host.test.ts`: the main thread may import `@numerouno/rules` as **types only**;
   no game logic on the main thread.

### Fable redo of S01–S03 (do this first)
M1-E4-S01 (camera rig, lighting), S02 (cards) and S03 (animator) were planned for Fable but were built by Opus while Fable
was unavailable; S09 then wired in the Fable-made asset pack. Act as the art director who owns the final look:
- Audit `layout.ts` `cameraPreset` / `WARUNG_TUNING` (camera angles, FOV, lighting, tone mapping, exposure, lightmap intensity)
  against `assets/m1/preview/warung_landscape.png` and `warung_portrait.png` and `design/assets/table-arenas.md` §3. Retune
  freely. The **API** of `layout.ts` (`seatAnchors`, `cameraPreset`, `WARUNG_TUNING` names, table 2.2×1.5 at y 0.75) stays; values
  may change — update `tests/unit/client/layout.test.ts` only where a value (not a contract) changed, and say why.
- Audit the S09 card rendering (`cards.ts`): card material/shading, edge colour, texture filtering/anisotropy, how faces read
  at 10 players in portrait, hand fan readability. Compare with `assets/m1/preview/cards_fan.png` / `cards_hero.png`. Fix what is off.
- Treat the S03 animator as a draft: keep its contract (event queue; snapshot shown only after its tweens; skip/overflow
  fast-forward; pure math, no three.js; `Pose` / `Step` shapes may grow), rewrite internals wherever feel requires it.
- Record each change in the sign-off as "S01/S02/S03 redo: before → after, why", with before/after screenshots.

### Scope
Make the table *feel* right per §Motion Language, keeping the S03 architecture (event queue; a snapshot is shown only after its
tweens; skip + overflow fast-forward; animator stays pure math, no three.js in it).
1. **Data-driven motion config.** Move `MOTION` out of code into `data/config/motion.json` with, per knob, `{ value, min, max }`
   taken from the §Motion Language "Safe range" column. A pure loader clamps every value into its range (and reports what it
   clamped); animator reads the loaded object. Three profiles derived from it: `normal`, `fast` (×~0.6 flights/staggers, holds
   per §Motion Language, still clamped), `reduced` (the reduced-motion column). Until the Settings screen (M1-E4-S05) exists,
   select with `?motion=normal|fast|reduced`; `prefers-reduced-motion: reduce` selects `reduced` when no param is given.
2. **Missing beats** (S03 left these as "snapshot just lands"): deal (arc + stagger + land squash/elastic settle), 7-swap / 0-rotate
   (card-back bundles on crossing arcs), win beat (winner hand pop back.out(2), slow orbit), elimination (already exists — retune to
   spec: bounce.out slide, seat desaturate hook, slow yaw drift). Stack-grow stamp slam and big-draw stream: retune to spec.
   Colour pick is HUD (M1-E4-S04) — leave it, note it.
3. **Own-card real 3D flip** mid-glide on draw (180° about the long axis), opponents stay face-down — verify S03 does this; fix if not.
4. **Camera**: action-focus refit `distance = R / (tan(fov/2) · min(1, aspect))`, exponential smoothing `1 − exp(−dt·k)` on position
   and look target, hold then ease back to the `cameraPreset` view, elevation floor, interruptible. A small data shot table
   (`R`, target) per event kind lives in `motion.json`. `cam_reaction` on elimination / win / +10 and up; disabled in `reduced`.
   Keep `layout.ts` `cameraPreset` as the rest view (do not change its contract or its tests).
5. **Avatar sync**: the avatar clips S09 maps to events must start on the same beat as the card motion (play_card at arc start,
   recoil when the big-draw stream lands, collapse at the elimination beat start, win at the win beat). Timing only — do not
   re-author clips.
6. **Tween library**: do NOT add GSAP or any dependency. Extend the in-house easing helpers in `animator.ts` (back.out, power*,
   elastic.out, bounce.out, smoothstep) — record this choice in the sign-off (the spec's GSAP note is superseded: no license
   check needed, zero bundle cost).

### Rules
- Red first: write/extend Vitest tests BEFORE the code and run them to see them fail. Minimum: motion.json loader clamps
  out-of-range values and fills defaults; `fast` and `reduced` profiles stay inside safe ranges; `stepsFor` returns steps for
  deal / swap / rotate / win events; every step duration equals the config value (no hardcoded seconds left in animator.ts —
  grep for numeric literals and justify any that remain); camera refit distance formula for portrait and landscape aspects;
  reduced profile emits no camera-reaction and no stream. Tests are deterministic (no wall clock, no random seeds).
- No game logic on the main thread; no new dependency; doc comments on exported APIs; budgets unchanged (≤100 draw calls,
  ≤150k tris, JS main bundle ≤300 KB gz).
- Mark deliberate simplifications with a `ponytail:` comment naming the ceiling and the upgrade path.

### Evidence (BLOCKING — a parse check is not a run)
- `pnpm dev`, open `?play=bots` with 4 and 10 players (and `?motion=fast`, `?motion=reduced`). Drive it with a throwaway Playwright
  script (chromium; `@playwright/test` 1.64.1 is installed) that captures **frame sequences** (every ~80 ms for ~3 s) around: a deal,
  a normal play, a +4/+6 stack, a big draw ≥ +10 with camera reaction, a 7-swap, an elimination, a win. Use `?seed=` so runs repeat.
- Save to `production/qa/evidence/m4-e2-s01/` as contact sheets (one PNG per beat, frames tiled with timestamps — build them with
  a small node/canvas or Python Pillow script; `assets/m1/.venv` may not exist, create one with `uv venv` if you need Pillow) plus
  one landscape (1600×900) and one portrait (430×932) still per profile.
- **Open and look at every image yourself.** Check: arrivals overshoot, departures are quick, nothing interpenetrates, the fan stays
  parallel, camera never dips under the table, portrait keeps the table in the upper ~55%, reduced mode has no arcs/stream/camera moves.
  Iterate until it reads right; never declare feel done from code.
- Write `production/qa/evidence/m4-e2-s01/signoff.md`: final values vs spec start values and why each changed, frame-time
  numbers (renderer.info calls/tris, average frame ms over 10 s at 10 players), what was left out and where it goes.

### Finish
`pnpm test:unit`, `pnpm lint`, `pnpm build`, `pnpm build:single`, `pnpm smoke` all green. Update `production/plan.md` (mark the row
done) and append a short "Session" block to `production/session-state/active.md`. One commit:
`feat: motion language pass + Fable redo of table look` with body `Story: M4-E2-S01` (and `Redo: M1-E4-S01, M1-E4-S03`) and a line referencing `design/assets/vfx-audio-cues.md §Motion Language`.
Do not push. Report to the user (Bahasa Indonesia): what changed, test count, evidence paths, deviations, open questions.

---
## Prompt B — M4-E1-S04 Avatar set expansion + emote animations

You are the character artist, rigger and technical artist for **NumeroUno +62** (browser card game, repo = the current folder).
Story **M4-E1-S04 Avatar set (chibi) + emote animations** (`production/plan.md`, row M4-E1-S04). Model: Fable.
Work autonomously; open choices: legibility at small size first, then warmth/comedy, then performance — record each in
`assets/m1/DECISIONS.md` (Avatars section). Reply to the user in Bahasa Indonesia; all files in English. Do not ask "May I write"
or before committing this story; DO ask before pushing, deleting history, or replacing any shipped M1 asset in a way that breaks
its current file name / key / offset contract.

### Context you must know
The M1 avatar set already exists and is wired into the game (M1-E4-S09): `assets/m1/avatars/` — `base_body.glb` (18 joints),
4 hair/headwear (`slick`, `peci`, `hijab`, `bucket`), 3 tops (`tee`, `batik`, `jacket`), `anims.glb` (8 clips: idle, play_card,
draw_card, recoil, collapse, shout, win, clap), `faces_atlas` (4×4, 16 faces), `palette_strip.png` + `palette.json`,
`bot_presets.json` (10 bots). It is generated by scripts — **extend those scripts; do not hand-edit glbs or start a parallel pipeline.**
This story **adds to** that set; every existing file name, material name (`avatar_palette`, `avatar_hair`, `avatar_face`),
bone name, palette offset and face index must keep working so the game code needs no change for existing content.

### Read first
1. `CLAUDE.md`, `production/session-state/active.md` (last 3 "Session" sections).
2. `design/assets/avatars.md` — whole doc (it is short): §2 slots, §3 reactions table, §4 rig + anim budget, §5 license rules, §6 checklist.
3. `design/art-bible.md` — palette/shape/character sections (Grep `^#` and read the relevant ranges); `assets/m1/brand/palette.json` is
   the final palette and supersedes hexes in art-bible §3.
4. `assets/m1/README.md` "Avatars", `assets/m1/DECISIONS.md` Avatars section, `assets/m1/STATE.md` Avatars section (regeneration order,
   per-clip reach table), `assets/m1/QA.md` Avatars checks, `assets/m1/TOOLS.md` (Blender 5.3 at `/opt/homebrew/bin/blender` — its
   Python API is newer than your training data: probe with `blender -b --python-expr` and introspection before using remembered
   operator/node names; `basisu` for KTX2; `npx --yes @gltf-transform/cli` for meshopt; plain `ls` is shadowed, use `/bin/ls`).
5. Scripts: `assets/m1/scripts/avatar_common.py`, `avatar_textures.py`, `avatar_build.py`, `avatar_anim.py`, `avatar_finish.py`,
   `avatar_preview.py`, `avatar_post.py`, `qa_lib.py`, `qa_manifest.py`.
6. Game side: the avatar module S09 added in `src/client/scene/` and how it maps clips to events; `bot_presets.json` consumers.
7. The Python venv `assets/m1/.venv` is not in git and may be missing: recreate it with
   `uv venv assets/m1/.venv --python 3.12 && uv pip install --python assets/m1/.venv/bin/python pillow numpy fonttools brotli scikit-image cairosvg`.
   Run Python with `-I`.

### State after Prompt A (536615e, read before starting)
- `production/qa/evidence/m4-e2-s01/signoff.md` §5–§8: animator now has `frame.fx`, motion profiles in
  `data/config/motion.json`, avatar clips synced to beats in `src/client/scene/avatars.ts`. Keep that beat sync working;
  new reaction clips must start on the same beats (read how `avatars.ts` is driven from the animator).
- URL params for captures: `?play=bots&players=2..10&seed=<n>&motion=normal|fast|reduced`; `window.renderInfoMax`
  and `window.motionBeat` exist for scripts.
- Owned by this story (from Prompt A §8): the **seat-0 avatar** — the player's own avatar seen from behind, as in
  `assets/m1/preview/avatars_at_table.png`. S09 hid it because it covered the hand. Bring it back only if it does not cover
  any card of the hand fan in landscape AND portrait at 4 and 10 players (e.g. a lower/narrower back pose, offset, or
  fade); otherwise keep it hidden and record why.
- The 10-player shot shows side-seat avatars crowding the table edge: check reach/elbows of every new clip against the
  table rim at 10 players.
- Do not touch the HUD (M1-E4-S04 runs locally in parallel); do not change `animator.ts` beyond what reaction wiring needs.

### Deliverables (from avatars.md §2–§4, M3 + M2 rows of §6)
1. **Hair / headgear: 4 more** to reach 8 — `helm_ojek` (open-face motorbike-taxi helmet, visor up, original shape, no brand marks),
   plus 3 of your choice that read Indonesian everyday (e.g. curly/kriting, long tied, kopiah-less short crop, songkok-free cap).
   Hijab and peci variants, if added, stay plain and respectful — everyday wear, never a joke. ≤500 tris each.
2. **Tops: 3 more** to reach 6 — `jersey` (original crest-free football-style shirt) + 2 more (e.g. kaos oblong + sarung over shoulder,
   koko shirt, hoodie). 4 colourways each via the existing palette mechanism (U offset × 1/4). ≤400 tris each.
3. **Accessories: 5** (`glasses`, `headphones`, `towel_shoulder`, `toothpick`/`cigarette-free` mouth prop alternative, `none`) —
   new slot, bound by bone name like hair/tops, ≤200 tris each. Decide and document whether accessories share `avatar_palette`.
4. **Table flair: 4** (kopi in glass, teh in glass, es jeruk, snack plate e.g. gorengan) — static props on the table edge, ≤150 tris,
   on the palette strip or a tiny atlas; must not add a draw call per seat (design them to be merged/instanced).
5. **Faces**: keep the 16-cell atlas; add any face a new reaction needs only by replacing an *unused* cell or growing to 4×5 —
   if the grid changes, keep existing indices and update `faces_atlas.json`.
6. **Clip library to ~20** (avatars.md §4): add idle_b, fidget (turn timer low: glance at wrist), draw_card_pile (pile-of-pain variant),
   smug (lean-in on playing ≥ +6), slump_idle (after collapse), fist_pump (eliminates someone), sulk (loser), and the **6 manual emotes**:
   laugh, cry, shock, angry, taunt_wave, thumbs_up. Each ≤2 s except idles, starts on the idle base pose and returns to it
   (except collapse→slump_idle chain), 24 fps, meshopt, whole `anims.glb` ≤1.5 MB. Comedy, never violence: nothing hits anyone.
   Also fix the known residual: `collapse` slides the root 0.36 m — check against the table edge at every seat count 2–10 using
   `layout.ts` seat anchors; reduce if it clips into the table or a neighbour.
7. **Reaction table** `assets/m1/avatars/reactions.json`: event → `{clip, face, prop?, then?}` covering every row of avatars.md §3,
   so the game reads data instead of hardcoding (game wiring of new events belongs to M3-E5-S02 / later stories — but update the S09
   avatar module just enough to read `reactions.json` for the events it already handles, with a unit test, red first).
8. Update `bot_presets.json` so the 10 bots use the wider set (keep names and ids), `palette.json`, `manifest.json`, README, DECISIONS,
   STATE, QA, LICENSES (all original — no third-party meshes unless CC0 with the license file saved and logged in `LICENSES.md` and
   `docs/licenses/assets.md`; no AI likenesses of real people).

### Budgets (hard)
≤5k tris per avatar incl. gear (10 avatars ≤50k), skinned avatar ≤3 draw calls typical (body+hair+top+face; accessory may share),
whole scene at 10 players still ≤100 draw calls / ≤150k tris in the game (measure via `renderer.info` in `?play=bots` 10 players),
textures KTX2, all textures in `avatars/` together ≤4 MB GPU.

### QA and evidence (BLOCKING)
- Extend `qa_*` checks: tri counts, joint names (exactly the 18), every glb re-binds to the body skeleton by name, offsets in range,
  all clips start/end on base pose (except the collapse chain), anim size, reactions.json keys resolve to existing clips/faces.
  Final `QA.md` summary must be all PASS.
- Previews in `assets/m1/preview/` (git-ignored — that is fine): lineup of all hair × tops, accessories sheet, flair sheet,
  per-clip GIF/contact sheet, the 10 bots at the table. **Open and look at every image**; iterate until each reads at the game's
  10-player camera distance (~48 px head height).
- In-game: run `pnpm dev`, `?play=bots` 4 and 10 players, landscape 1600×900 + portrait 430×932 screenshots to
  `production/qa/evidence/m4-e1-s04/` (these ARE retained in git), look at them, plus `signoff.md` with budgets measured in-game.

### Finish
`pnpm test:unit`, `pnpm lint`, `pnpm build`, `pnpm build:single`, `pnpm smoke` green. Update `production/plan.md` row and append a
"Session" block to `production/session-state/active.md`. Commit (one or two commits: assets, then game wiring), Conventional Commits,
body `Story: M4-E1-S04`, referencing `design/assets/avatars.md`. Do not push. Report to the user in Bahasa Indonesia: what was added,
budgets measured, evidence paths, deviations, open questions (e.g. colourway picks to confirm).
---
