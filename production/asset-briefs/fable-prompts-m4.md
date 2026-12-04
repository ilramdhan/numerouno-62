# Fable prompts — remaining fable-labelled stories (written 2026-12-04)

Fable-labelled stories in `production/plan.md` (A: M4-E2-S01, B: M4-E1-S04, C: M4-E1-S00 arena assets). They run in the Claude app (model Fable) pointed at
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
- Do not touch the HUD (M1-E4-S04 is a separate story); do not change `animator.ts` beyond what reaction wiring needs.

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

---
## Prompt C — M4-E1-S00 Arena asset pack A2–A4 (Pasar Malam, Rooftop Jakarta, Pos Ronda)

Preconditions: Prompt B (M4-E1-S04) merged; clean working tree. Assets only — the game integration is a separate
story (M4-E1-S01..S03) done in the main session, so **do not edit anything under `src/`**.

You are the art director, technical artist and 3D environment artist for **NumeroUno +62** (browser card game,
three.js 0.186.1, WebGL2, mobile-first, 60 fps; repo = the current folder). Story **M4-E1-S00** (`production/plan.md`).
Model: Fable. Produce three new arenas as a pack **built exactly like the M1 Warung Kopi arena**, by extending its
scripts so the whole set regenerates the same way. Work autonomously; when a choice is open pick **legibility first
(cards and avatars read best), then warmth, then performance**, and record it in `DECISIONS.md`. Look at every image
you render and iterate until it meets the checks; never declare an arena done from code alone. Reply to the user in
Bahasa Indonesia; all files in English. Do not ask "May I write" or before committing; DO ask before pushing,
deleting history or changing any shipped M1 file in a way that breaks its name/contract.

### Read first
1. `CLAUDE.md`; `production/session-state/active.md` (last 3 "Session" sections).
2. `design/assets/table-arenas.md` — §1 (A1 for reference; **A2, A3, A4 are your spec**: mood, props, lighting, budget),
   §2 seating, §3 camera, Lighting note, §4 checklist (felt per arena, lightmap per arena).
3. `design/art-bible.md` — Grep `^#`, read palette/lighting/shape-language/cultural-respect sections.
   `assets/m1/brand/palette.json` is the final palette (supersedes art-bible §3 hexes).
4. `production/asset-briefs/fable-asset-pack-prompt.md` §0 ground rules (trademark: no real brands, fictional copy only)
   and **§4 Arena A1 in full** — your brief is "§4, three more times", with the per-arena content below.
5. `assets/m1/README.md` (Arena + lightmap binding), `assets/m1/DECISIONS.md` "Arena" section (camera reality: no real sky
   is ever in frame from the game camera — backdrops are hazy walls; lightmap layout; sun grade; vertex AO), `assets/m1/STATE.md`
   "Arena" (regeneration order + dimensions), `assets/m1/QA.md` Arena checks, `assets/m1/TOOLS.md` (Blender 5.3 at
   `/opt/homebrew/bin/blender` — newer API than your training: probe with `blender -b --python-expr` before using remembered
   operator/node names; `basisu`; `npx --yes @gltf-transform/cli`; plain `ls` is shadowed, use `/bin/ls`).
6. Scripts to extend: `assets/m1/scripts/env_common.py` (`camera()`, `seat_positions()`), `env_textures.py`, `env_build.py`,
   `env_lightmap.py`, `env_preview.py`, `env_finish.py`, `qa_lib.py`, `qa_manifest.py`. Parameterise them by arena id
   (`ENV_ARENA=warung|pasarmalam|rooftop|posronda`, default `warung`) rather than copying; **re-running with the default must
   reproduce the M1 warung files byte-for-byte or with only explained differences** (check with `git diff --stat assets/m1/env`).
7. How the game consumes an arena today: `src/client/scene/warung.ts`, `assets.ts`, `layout.ts` (`WARUNG_TUNING` — lightmap
   intensity π because unlit lightmaps are scaled by 1/π, no tone mapping, exposure 1). Read only; your files must load with
   the same code path (same material extras, same felt slot name, same UV2 lightmap convention).
8. The Python venv `assets/m1/.venv` is not in git and may be missing: `uv venv assets/m1/.venv --python 3.12 &&
   uv pip install --python assets/m1/.venv/bin/python pillow numpy fonttools brotli scikit-image cairosvg`. Run Python with `-I`.

### Contract (do not change — identical to A1)
- Game space: glTF 2.0, Y-up, 1 unit = 1 m, origin = table centre on the floor, +Z toward the local player.
- **Shared table**: keep `assets/m1/env/table_base.glb` (ellipse 2.2 × 1.5 at y 0.75). Each arena only adds its own felt
  `felt_<arena>.ktx2/.png` 1024² (bound to slot `felt`) and its own lightmap region for the table.
- Ring 1.0×–1.6× of the table ellipse **completely clear** (0 vertices above the floor inside it); nothing between camera
  and table; props behind (−Z) and at the sides frame the shot.
- Camera for previews = `env_common.camera(aspect)` (FOV 40° vertical, elevation 33.5°, d = 2.9 / (tan 20° · min(1, aspect))).
- Materials `KHR_materials_unlit` with `extras {lightMap, lightMapTexCoord: 1, lightMapColorSpace: "srgb", vertexAO: "COLOR_0"}`;
  emissives as A1's bulbs; ≤ 3 merged meshes per arena (opaque, cutout, emissive); one atlas per arena ≤ 2048² (1024² preferred);
  external KTX2 textures via `KHR_texture_basisu`, sRGB, full mips; meshopt-compressed glbs. Stools/avatars stay dynamic (not baked).
- Output folder: `assets/m4/arenas/<arena>/` with `<arena>.glb`, `<arena>_atlas.ktx2/.png`, `<arena>_lightmap.ktx2/.png`,
  `felt_<arena>.ktx2/.png`; animated pieces (ferris wheel, kites, coil smoke) as **separate small glbs** with a named node the
  game can rotate/sway — never baked motion. Scripts stay in `assets/m1/scripts/` (one pipeline). Previews go to
  `assets/m4/preview/` and must be git-ignored like `assets/m1/preview/` (add the rule to `.gitignore`).

### Per-arena content (from table-arenas.md §1; keep everything fictional and respectful)
- **A2 Pasar Malam** — gentle early-evening fair at blue hour, **lantern-lit, not neon**: sky/backdrop soft dusty lavender,
  never black; scene value stays mid-light; no saturated coloured light. Props: paper-lantern strings (low warm emissive),
  2–3 stall awnings with fictional signage (e.g. "MARTABAK", "SATE", "KEMBANG GULA" — dishes, not brands), balloon bunch,
  cotton-candy cart, ferris-wheel **flat soft-lit billboard** far behind (separate glb, node `ferris_wheel`, pivot at hub).
  Lighting: warm lantern pools over the table + bright dusk ambient. Budget **35k tris, 10 MB GPU textures, ≤25 draw calls**.
- **A3 Rooftop Jakarta** — airy late-afternoon rooftop, the lightest, most open map. Props: skyline as 2 pre-blurred warm-haze
  parallax billboard planes (generic towers; a **generic** national-monument-like silhouette far away, not a detailed replica),
  water tank, potted plants, laundry line (humour), parapet, 2 kite billboards (separate glb, nodes `kite_0`, `kite_1`).
  Lighting: bright soft sky ambient + low golden key. Budget **20k tris, 9 MB, ≤18 draw calls**.
- **A4 Pos Ronda** — neighbourhood-watch hut at golden hour, maximum cultural recognition, warm and homely. Props: wooden
  hut frame with bamboo/plank bench (table still the shared one — the hut frames it, it does not replace it), hanging
  kentongan (slit drum; separate glb, node `kentongan`, pivot at the rope, it swings on elimination), thermos + glasses,
  mosquito-coil with a wisp (separate tiny glb, node `coil_smoke`, alpha card), rice-field planes beyond catching low sun,
  a few palms. Lighting: warm sun through the hut opening, soft green bounce from the fields. Budget **22k tris, 8 MB, ≤18 draw calls**.
- Style for all: chunky low-poly, 2–3 value steps per prop, rounded silhouettes, flat colour + gentle gradient, no hard blacks,
  same hand as the warung (it must look like the same game). Cards must remain the most readable thing on screen; the table
  the brightest calm area.

### Checks (put results in `assets/m1/QA.md`, new "Arenas A2–A4" section; final summary all PASS)
Per arena: tri count, mesh/primitive count, estimated draw calls, GPU texture bytes (KTX2), ring-clear vertex test, lightmap
present on UV2 with no NaN/black texels below the floor value, all external URIs resolve, glb validates
(`npx --yes gltf-validator` or gltf-transform inspect), animated nodes exist by name with correct pivots, warung default run
unchanged. Update `assets/m1/manifest.json` (or add `assets/m4/manifest.json` with the same schema), README (new "Arenas A2–A4"
section with the file map and animated-node names), DECISIONS, STATE (regeneration commands per arena), LICENSES (all made here;
any CC0 kitbash must have its license file saved and logged here and in `docs/licenses/assets.md`; no AI likenesses of people).

### Previews (view every one yourself)
Per arena: `<arena>_landscape.png` 1600×900 and `<arena>_portrait.png` 900×1600 from the game camera with 6 tinted stools and a
few real card meshes using `cards/card_atlas_4k.png`; plus one `arenas_compare.png` sheet with A1–A4 side by side at the same
camera. Compare against `assets/m1/preview/warung_landscape.png`: same brightness band on the table, same style, clearly
different place. Iterate until each reads at a glance as its place and the cards pop.

### Finish
Commit (Conventional Commits; e.g. `feat: arena asset pack A2-A4` + `Story: M4-E1-S00`, referencing `design/assets/table-arenas.md`).
Previews are not committed (git-ignored). Update the `production/plan.md` M4-E1-S00 row and append a "Session" block to
`production/session-state/active.md` including a short **integration handover** for M4-E1-S01: file paths, animated node names
and intended motion, per-arena tuning values the game should use (lightmap intensity, background colour), and anything unverified.
Do not push. Report to the user in Bahasa Indonesia: what was made, budgets per arena, preview paths, deviations, open questions.
