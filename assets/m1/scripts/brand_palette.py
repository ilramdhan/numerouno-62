"""Brand palette: tune the four suit colours until every scripted check passes, then write
brand/palette.json, brand/palette.css and the "Palette" table in QA.md.

Run: .venv/bin/python -I scripts/brand_palette.py
The tuner is a deterministic grid search in CIELCh around the brief's starting hexes; it keeps
each suit inside its hue family, never lowers chroma much (ADDENDUM: clearly saturated), and
picks the feasible set closest to the starting values.
"""
import itertools
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import (BRAND, CVD_MATRICES, ROOT, de2000, lab, lch, lch_to_hex, scale_lightness,  # noqa: E402
                      shift_lch, simulate_cvd, upsert_section, wcag_contrast)

NEUTRALS = {"ink": "#3B332C", "paper": "#FAF3E7", "panel": "#F1E6D4", "mist": "#A89F94",
            "danger_text": "#B23A3A", "danger_fill": "#D95959", "gold": "#F0D48A"}
INK, PAPER = NEUTRALS["ink"], NEUTRALS["paper"]
BACK = "#5A4636"
SUITS = {  # engine id -> name, glyph, start hex, search window (dL range, chroma factors, dH range)
    "red": dict(name="Bara", meaning="ember", glyph="triangle", char="▲", file="suit_bara", start="#E0483E",
                dL=range(-10, 5, 2), cf=(0.94, 1.0, 1.06), dH=range(-10, 7, 4)),
    "yellow": dict(name="Kunyit", meaning="turmeric", glyph="circle", char="●", file="suit_kunyit", start="#F2C230",
                   dL=range(-2, 7, 2), cf=(0.94, 1.0, 1.06), dH=range(-6, 7, 3)),
    "green": dict(name="Daun", meaning="leaf", glyph="diamond", char="◆", file="suit_daun", start="#3FA65A",
                  dL=range(0, 15, 2), cf=(0.94, 1.0, 1.06, 1.12), dH=range(-16, 9, 4)),
    "blue": dict(name="Laut", meaning="sea", glyph="star", char="★", file="suit_laut", start="#2F7FD0",
                 dL=range(-12, 5, 2), cf=(0.94, 1.0, 1.06, 1.12), dH=range(-4, 21, 4)),
}
ORDER = list(SUITS)
KINDS = list(CVD_MATRICES)
# thresholds from BRIEF 2.1, and the slightly stricter ones the tuner aims for (safety margin)
T = dict(de_normal=25.0, de_cvd=15.0, rg_gap=12.0, grey_gap=8.0, ink=4.5)
M = dict(de_normal=27.0, de_cvd=16.5, rg_gap=13.5)


def candidates(s):
    L0, C0, H0 = lch(s["start"])
    out = []
    for dL, cf, dH in itertools.product(s["dL"], s["cf"], s["dH"]):
        hx, ok = lch_to_hex(L0 + dL, C0 * cf, H0 + dH)
        if ok and hx not in [o[0] for o in out]:
            out.append((hx, de2000(hx, s["start"])))
    return out


def pair_metrics(a, b):
    return {"normal": de2000(a, b), **{k: de2000(simulate_cvd(a, k), simulate_cvd(b, k)) for k in KINDS}}


def grey_rule(hexes):
    """At least three suits whose L* values are pairwise >= 8 apart."""
    Ls = [lab(h)[0] for h in hexes]
    return any(all(abs(Ls[i] - Ls[j]) >= T["grey_gap"] for i, j in itertools.combinations(tri, 2))
               for tri in itertools.combinations(range(4), 3))


def evaluate(hexes):
    """All brief checks for a {suit: hex} dict -> (rows, all_pass)."""
    rows, ok = [], True
    for a, b in itertools.combinations(ORDER, 2):
        m = pair_metrics(hexes[a], hexes[b])
        p = m["normal"] >= T["de_normal"] and all(m[k] >= T["de_cvd"] for k in KINDS)
        ok &= p
        rows.append((a, b, m, p))
    gap = abs(lab(hexes["red"])[0] - lab(hexes["green"])[0])
    grey = grey_rule([hexes[s] for s in ORDER])
    return rows, gap, grey, ok and gap >= T["rg_gap"] and grey


def tune():
    cand = {k: candidates(s) for k, s in SUITS.items()}
    # green must carry ink text directly (keeps two light suits ink-on-field, two dark suits chipped)
    cand["green"] = [c for c in cand["green"] if wcag_contrast(INK, c[0]) >= 4.6] or cand["green"]

    def ok_matrix(a, b):
        m = np.zeros((len(cand[a]), len(cand[b])), dtype=bool)
        for i, (ha, _) in enumerate(cand[a]):
            sa = [simulate_cvd(ha, k) for k in KINDS]
            for j, (hb, _) in enumerate(cand[b]):
                if de2000(ha, hb) < M["de_normal"]:
                    continue
                if {a, b} == {"red", "green"} and abs(lab(ha)[0] - lab(hb)[0]) < M["rg_gap"]:
                    continue
                m[i, j] = all(de2000(x, simulate_cvd(hb, k)) >= M["de_cvd"] for x, k in zip(sa, KINDS))
        return m

    ok = {(a, b): ok_matrix(a, b) for a, b in itertools.combinations(ORDER, 2)}
    cost = {k: np.array([c[1] for c in v]) for k, v in cand.items()}
    best = None
    for r, y in itertools.product(range(len(cand["red"])), range(len(cand["yellow"]))):
        if not ok[("red", "yellow")][r, y]:
            continue
        mask = (ok[("green", "blue")] & ok[("red", "green")][r][:, None] & ok[("red", "blue")][r][None, :]
                & ok[("yellow", "green")][y][:, None] & ok[("yellow", "blue")][y][None, :])
        if not mask.any():
            continue
        c = np.where(mask, cost["green"][:, None] + cost["blue"][None, :], np.inf) + cost["red"][r] + cost["yellow"][y]
        g, b = np.unravel_index(np.argmin(c), c.shape)
        hexes = {"red": cand["red"][r][0], "yellow": cand["yellow"][y][0],
                 "green": cand["green"][g][0], "blue": cand["blue"][b][0]}
        if (best is None or c[g, b] < best[0]) and evaluate(hexes)[3]:
            best = (float(c[g, b]), hexes)
    if best is None:
        raise SystemExit("no feasible palette in the search window")
    return best[1]


def index_treatment(field):
    """Corner-index treatment decided from measured contrast (BRIEF 2.1)."""
    ink_c, paper_c = wcag_contrast(INK, field), wcag_contrast(PAPER, field)
    if ink_c >= T["ink"]:
        return {"treatment": "ink_on_field", "text": INK, "chip": None, "outline": None,
                "contrast": round(ink_c, 2), "note": "ink numeral and glyph printed straight on the field"}
    return {"treatment": "paper_chip", "text": INK, "chip": PAPER, "outline": None,
            "contrast": round(wcag_contrast(INK, PAPER), 2),
            "note": (f"ink on field is {ink_c:.2f}:1 and paper on field {paper_c:.2f}:1 (both < 4.5), so the "
                     "index sits in a small rounded paper chip with ink numeral + ink glyph")}


def main():
    hexes = tune()
    rows, gap, grey, all_ok = evaluate(hexes)
    suits = {}
    for k, s in SUITS.items():
        f = hexes[k]
        L, C, H = lch(f)
        suits[k] = {
            "id": k, "name": s["name"], "meaning": s["meaning"], "glyph": s["glyph"], "glyph_char": s["char"],
            "glyph_file": f"brand/glyphs/{s['file']}.svg", "start": s["start"], "field": f,
            "edge": scale_lightness(f, 0.75),
            "gradient": {"from": shift_lch(f, dL=5, dH=2), "to": shift_lch(f, dL=-6, dH=-2),
                         "direction": "top-left to bottom-right; 'from' is the lit corner"},
            "lab_L": round(L, 1), "chroma": round(C, 1), "hue": round(H, 1),
            "contrast": {"ink_on_field": round(wcag_contrast(INK, f), 2),
                         "paper_on_field": round(wcag_contrast(PAPER, f), 2)},
            "cvd": {kind: simulate_cvd(f, kind) for kind in KINDS},
            "index": index_treatment(f),
        }
    checks = {
        "thresholds": T,
        "pairs": [{"a": a, "b": b, **{k: round(v, 1) for k, v in m.items()}, "pass": bool(p)} for a, b, m, p in rows],
        "red_green_L_gap": round(gap, 1), "red_green_L_gap_pass": bool(gap >= T["rg_gap"]),
        "greyscale_rule_pass": bool(grey), "all_pass": bool(all_ok),
    }
    palette = {
        "meta": {"pack": "NumeroUno +62 M1", "generated_by": "scripts/brand_palette.py", "date": "2026-12-04",
                 "colour_space": "sRGB", "cvd_model": "Machado 2009, severity 1.0"},
        "neutrals": NEUTRALS,
        "accents": {"gold_light": shift_lch(NEUTRALS["gold"], dL=5, dC=-8), "gold_dark": shift_lch(NEUTRALS["gold"], dL=-14, dC=8),
                    "gold_deep": shift_lch(NEUTRALS["gold"], dL=-30, dC=10), "ink_soft": "#5A4E44"},
        "suits": suits,
        "wild": {"field": INK, "edge": scale_lightness(INK, 0.75), "index": {"treatment": "paper_on_field", "text": PAPER,
                 "chip": None, "outline": None, "contrast": round(wcag_contrast(PAPER, INK), 2)},
                 "pinwheel": {k: hexes[k] for k in ORDER}},
        "back": {"field": BACK, "border": NEUTRALS["gold"], "lattice": shift_lch(BACK, dL=8)},
        "index_policy": ("Per-suit `index.treatment` is the minimum that passes 4.5:1. `paper_chip` = rounded paper chip, "
                         "ink numeral + ink suit glyph; `ink_on_field` = ink numeral + glyph on the field. Applying the "
                         "paper chip to all four suits for consistency is also valid (ink on paper 11:1)."),
        "checks": checks,
    }
    BRAND.mkdir(exist_ok=True)
    (BRAND / "palette.json").write_text(json.dumps(palette, indent=2, ensure_ascii=False) + "\n")

    css = ["/* NumeroUno +62 brand palette - generated by scripts/brand_palette.py, do not edit */", ":root {"]
    css += [f"  --nu-{k.replace('_', '-')}: {v};" for k, v in NEUTRALS.items()]
    css += [f"  --nu-{k.replace('_', '-')}: {v};" for k, v in palette["accents"].items()]
    for k, s in suits.items():
        css += [f"  --nu-suit-{k}: {s['field']};  /* {s['name']} {s['glyph_char']} */", f"  --nu-suit-{k}-edge: {s['edge']};",
                f"  --nu-suit-{k}-from: {s['gradient']['from']};", f"  --nu-suit-{k}-to: {s['gradient']['to']};"]
    css += [f"  --nu-wild-field: {INK};", f"  --nu-back-field: {BACK};", f"  --nu-back-lattice: {palette['back']['lattice']};",
            "  --nu-font-display: 'Bungee', sans-serif;", "  --nu-font-numeral: 'Baloo 2', sans-serif;",
            "  --nu-font-ui: 'Plus Jakarta Sans', sans-serif;", "}"]
    (BRAND / "palette.css").write_text("\n".join(css) + "\n")

    P = lambda b: "PASS" if b else "FAIL"  # noqa: E731
    md = ["## Palette", "", f"Generated by `scripts/brand_palette.py`. Overall: **{P(all_ok)}**", "",
          "| Suit | Start | Final field | L* | Ink on field | Paper on field | Ink direct on field (>= 4.5) | Index treatment | Edge | Gradient |",
          "|---|---|---|---:|---:|---:|---|---|---|---|"]
    for k, s in suits.items():
        md.append(f"| {k} / {s['name']} {s['glyph_char']} | `{s['start']}` | `{s['field']}` | {s['lab_L']} | "
                  f"{s['contrast']['ink_on_field']}:1 | {s['contrast']['paper_on_field']}:1 | "
                  f"{'yes' if s['contrast']['ink_on_field'] >= 4.5 else 'no, use chip'} | {s['index']['treatment']} ({s['index']['contrast']}:1) | "
                  f"`{s['edge']}` | `{s['gradient']['from']}` to `{s['gradient']['to']}` |")
    md += ["", "Ink below 4.5:1 on a field is not a failure of the palette: the brief asks for an index treatment "
           "there, recorded as `suits.<id>.index` in `palette.json`.", "",
           "| Pair | dE2000 normal (>= 25) | protan (>= 15) | deutan (>= 15) | tritan (>= 15) | Result |", "|---|---:|---:|---:|---:|---|"]
    md += [f"| {a} - {b} | {m['normal']:.1f} | {m['protan']:.1f} | {m['deutan']:.1f} | {m['tritan']:.1f} | {P(p)} |" for a, b, m, p in rows]
    Ls = ", ".join(f"{k} {suits[k]['lab_L']}" for k in ORDER)
    md += ["", f"- Red-green L* gap: **{gap:.1f}** (>= 12) -> {P(gap >= T['rg_gap'])}",
           f"- Greyscale rule (three suits pairwise >= 8 L* apart; {Ls}) -> {P(grey)}",
           f"- CVD simulation: Machado, Oliveira and Fernandes 2009, severity 1.0, applied in linear RGB."]
    upsert_section(ROOT / "QA.md", "brand:palette", "\n".join(md))
    print("\n".join(md))
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
