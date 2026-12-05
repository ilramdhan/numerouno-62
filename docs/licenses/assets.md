# Asset licence ledger

Updated: 2026-12-04 · Story: M4-E1-S04 · Detail ledger: `assets/m1/LICENSES.md` (one marked section per asset family, written by the asset scripts)

Purpose (from `design/assets/avatars.md` section 5): one place for the launch legal re-check that names every third-party source in the
shipped assets, with source URL, retrieval date, licence and files. Original, script-generated work is listed too, so that "no entry" never
has to be read as "not checked".

## Third-party sources

| Source | Source URL | Retrieved | Licence | Files | Attribution needed |
|---|---|---|---|---|---|
| Bungee (The Bungee Project Authors) | https://github.com/google/fonts/tree/main/ofl/bungee | 2026-12-04 | SIL OFL 1.1 | `assets/m1/brand/fonts/Bungee-Regular.woff2`, `OFL-Bungee.txt`; glyph outlines in logo, bursts, arena atlas | licence text shipped with the font |
| Baloo 2 (The Baloo 2 Project Authors) | https://github.com/google/fonts/tree/main/ofl/baloo2 | 2026-12-04 | SIL OFL 1.1 | `assets/m1/brand/fonts/Baloo2-{SemiBold,ExtraBold}.woff2`, `OFL-Baloo2.txt` | licence text shipped with the font |
| Plus Jakarta Sans (The Plus Jakarta Sans Project Authors) | https://github.com/google/fonts/tree/main/ofl/plusjakartasans | 2026-12-04 | SIL OFL 1.1 | `assets/m1/brand/fonts/PlusJakartaSans-{Regular,SemiBold,Bold}.woff2`, `OFL-PlusJakartaSans.txt` | licence text shipped with the font |
| Lucide `lucide-static` 1.87.0 | https://github.com/lucide-icons/lucide | 2026-12-04 | ISC (Feather-derived icons: MIT) | `assets/m1/ui/icons_sprite.svg` | no (keep the licence notice) |
| ElevenLabs-generated voice and crowd (AI) | https://elevenlabs.io | 2026-12-05 | Commercial use under ElevenLabs paid-plan terms (Starter plan); generated with eleven_multilingual_v2 and the sound-generation endpoint. Voices: Dakocan (plgKUYgnlZ1DCNh54DwJ), Cahaya (iWydkXKoiVtvdn4vLKp9), Putra (RWiGLY9uXI70QL540WNd), Nilasari (NPDHDOOQCSyifTJZOe6J) + 3 more crowd voices | `assets/m4/audio/src/vo/*.mp3` (sources, not shipped); shipped as `assets/m4/audio/voice.{ogg,m4a}` (VO, crowd mix, laugh, cheer) | no; keep the plan receipt/terms on file for the launch re-check |

## Original work (no third-party source)

| Asset family | Files | How it is made | Date |
|---|---|---|---|
| Brand (palette, glyphs, logo, icons) | `assets/m1/brand/` except the fonts above | `assets/m1/scripts/brand_*.py` | 2026-12-04 |
| Cards | `assets/m1/cards/` | `assets/m1/scripts/cards_*.py`, `cardlib.py` | 2026-12-04 |
| Arena | `assets/m1/env/` | `assets/m1/scripts/env_*.py` | 2026-12-04 |
| Arenas A2-A4 (Pasar Malam, Rooftop Jakarta, Pos Ronda; M4-E1-S00) | `assets/m4/arenas/` (glbs, KTX2 and PNG textures, animated glbs); signage text set in Bungee / Baloo 2 (OFL, listed above) | `assets/m1/scripts/env_arena_{pasarmalam,rooftop,posronda}.py` through the shared `env_*.py` pipeline; no external 3D or 2D source | 2026-12-04 |
| VFX, UI, stickers | `assets/m1/vfx/`, `assets/m1/ui/` except the icon sprite, `assets/m1/stickers/` | `assets/m1/scripts/vfx_*.py`, `ui_*.py`, `stickers_*.py` | 2026-12-04 |
| Avatars, M1 set | `assets/m1/avatars/`: `base_body.glb`, `hair_{peci,slick,hijab,bucket}.glb`, `top_{tee,batik,jacket}.glb`, `palette_strip.png`, `palette.json`, `faces_atlas.{png,ktx2,json}`, `bot_presets.json`, the 8 M1 clips in `anims.glb` | `assets/m1/scripts/avatar_*.py` | 2026-12-04 |
| Avatars, M4-E1-S04 "Avatar set + emotes" | `assets/m1/avatars/`: `hair_{helm_ojek,curly,ponytail,cap}.glb`, `top_{jersey,koko,hoodie}.glb`, `acc_{glasses,headphones,towel_shoulder,lollipop}.glb`, `flair.glb`, the 15 new clips (incl. `collapse_far`, `slump_idle_far`) and the re-authored `collapse` in `anims.glb`, the 21 new palette rows, `reactions.json` | `assets/m1/scripts/avatar_*.py` (meshes, rig, clips and textures are generated in code) | 2026-12-04 |
| Audio SFX (M4-E2-S02) | `assets/m4/audio/sfx.{ogg,m4a}` | original synthesis (no samples) by `assets/m1/scripts/audio_build.mjs`: card snap/thock, uh-oh sting, riffle, slide whistle, pentatonic plucks, chime, ratchet, whoosh/shuffle, heartbeat, knock, slap, gong, coin ring, fanfare, clock tick | 2026-12-05 |

## Notes

- **Avatars: the planned CC0 sources were not used.** `design/assets/avatars.md` sections 5-6 list "CC0 (Quaternius) restyled" for the base body and "CC0 (Kenney)" for the
  table-flair props. Neither pack was downloaded or used: the body, rig, wardrobe, accessories, flair props, clips and textures are all original and script-generated.
  There is no third-party mesh, texture, motion capture or scan in `assets/m1/avatars/`.
- Jersey colour sets are original (no club or national kit); helmet, cap and props carry no marks; all prop brands in the arena are invented.
- No AI-generated likeness of a real person is used; bot names are forms of address plus common given names.
- When a third-party asset is added later, add a row above with its URL, retrieval date, licence and files, and keep the licence file next to the asset.
