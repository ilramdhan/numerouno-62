# Addendum to BRIEF.md (2026-12-04, overrides BRIEF.md where they differ)

## Clean-room rule (user instruction)
Everything in this pack is made NEW. Do not open, read, import or imitate any existing asset, draft,
texture, procedural card code or scene code elsewhere in the repository (`src/`, `assets/` outside
`assets/m1/`, `prototypes/`, `design/assets/`, old screenshots). Allowed inputs: `BRIEF.md`, this
file, files already produced inside `assets/m1/`, and the studio skill/agent docs under `.claude/`
(process guidance only).

## Familiarity (user instruction: "as similar as possible so players adapt easily")
Maximise instant recognisability through the GENRE's shared conventions, which no one owns:
- suit colours: saturated, clearly red / yellow / green / blue — at a glance nobody may hesitate
  which is which. Softening for golden hour is secondary; if in doubt go more saturated.
- reverse = two arrows pointing opposite ways chasing each other; skip = circle with diagonal slash;
  draw cards = big "+2" / "+4" as the dominant read, with overlapping card silhouettes; wild = dark
  card with the four colours together; numbers = one huge numeral in the centre + small corner copies.
- corner index top-left and mirrored bottom-right on every card.
What stays ours (BRIEF §0 hard limits still apply, do not relax): no oval/tilted ellipse, no white
card border frame, no italic/slanted/drop-shadowed numerals, no four-quadrant-in-oval wild, no logo
echo. Centre is the wajik diamond, numerals upright Baloo 2, shape glyphs on every suit.

## Naming fix
BRIEF §2.3 / §3.2 still mention old suit names. Correct mapping everywhere:
red = Bara ▲, yellow = Kunyit ●, green = Daun ◆, blue = Laut ★.
Glyph files: suit_bara.svg, suit_kunyit.svg, suit_daun.svg, suit_laut.svg, wild_pinwheel.svg.
The "+62" badge is paper text on the Bara red (changed from ink for contrast, 3.97:1), with no leading dot.

## Quality bar beyond cards
Table, stools, warung location and atmosphere are judged as hard as the cards: the preview renders
must look like an inviting, finished game scene (warm light pool on the table, readable depth,
believable warung details), not a blockout. UI art (buttons, meter, icons, mode tiles, legends) must
share one visual system with the cards: same ink, paper, gold, radii, Bungee/Baloo 2/Plus Jakarta Sans.

## Environment
- Pack root: this folder (`assets/m1/`). All paths in BRIEF.md are relative to it.
- Python: `assets/m1/.venv/bin/python` (Pillow, numpy, fonttools, brotli, scikit-image, cairosvg).
- See TOOLS.md for the other tool paths. Scripts live in `scripts/`, must be re-runnable.
- Look at every rendered PNG with the Read tool and iterate; do not declare done from code alone.
- Append to STATE.md, DECISIONS.md, QA.md, LICENSES.md (create if absent; never overwrite others' sections).
- Do not git commit. Do not write outside `assets/m1/`.
