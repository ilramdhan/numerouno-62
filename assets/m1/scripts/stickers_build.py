"""NumeroUno +62 sticker pack generator (chat/emote stickers).

Run: .venv/bin/python -I scripts/stickers_build.py
Writes stickers/src/*.svg, stickers/sticker_atlas.{png,json,ktx2}, stickers/stickers.json,
preview/stickers_all.png, preview/stickers_small.png and the "stickers" sections of STATE/DECISIONS/QA.
"""
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from stickers_art import *  # noqa: F401,F403,E402
import stickers_art as A  # noqa: E402
from brandlib import FONTS, PREVIEW, ROOT, fmt, render_svg, upsert_section  # noqa: E402

OUT = ROOT / "stickers"
SRC = OUT / "src"


# ----------------------------------------------------------------------------- composition helpers
def pic_ribbon(art, fill, tilt=-3, art_tilt=0, style="notch"):
    def fn(lines):
        h = ribbon_h(lines, style=style)
        top_r = 222 - h
        ah = min(180, top_r + 24 - 22)
        ps = place(art(), 0, 0, 200, ah, 128, 22)
        if art_tilt:
            ps = group(ps, R(art_tilt, 128, 22 + ah / 2))
        return ps + ribbon(128, 222 - h / 2, RIB_W, h, fill, lines, tilt, style=style)
    return fn


def burst_sticker(fill, a, b, e, n, lo, hi, depth, seed, onfield=False, boost=(), lean=0.0, phase=0.0, tw=0.7, th=0.55,
                  extras_before=None, extras_after=None, cx=128, cy=128, tf="", rt=5, rn=9, maxsize=60, tcy=None):
    def fn(lines):
        ps = list(extras_before(lines)) if extras_before else []
        d, L = burst(cx, cy, a, b, e, n, lo, hi, depth, seed, boost, lean, phase, rt, rn)
        ps.append(part(d, fill, 8, tf=tf))
        inner, _ = burst(cx, cy, a * .84, b * .78, e, n, lo * .5, hi * .5, depth * .6, seed, boost, lean, phase, 3, 6)
        if fill in (GOLD, YEL):
            ps.append(part(inner, GOLD_LIGHT, 0, halo=False, tf=tf))
        ps += words(lines, cx, tcy if tcy is not None else cy, 2 * a * tw, 2 * b * th, onfield, tf=tf, maxsize=maxsize)
        if extras_after:
            ps += extras_after(lines)
        return ps
    return fn


def f_tumpuk(lines):
    ps = card(178, 186, 56, 80, YEL, 24) + card(200, 152, 56, 80, BLU, 46)
    ps += burst_sticker(RED, 118, 94, 2.4, 11, 10, 24, 12, 12, True, boost=((2, 10),), lean=.08, tw=.9, th=.84, cx=120, cy=120,
                        maxsize=96)(lines)
    ps += words(["+4"], 212, 184, 40, 26, onfield=True, maxsize=30) if False else []
    return ps


def f_ampun(lines):
    base = burst_sticker(GOLD, 116, 74, 2.3, 14, 10, 26, 12, 29, False, lean=-.1, tw=.84, th=.8, cx=128, cy=140, maxsize=90)
    ps = base(lines)
    ps += drop(48, 62, 1.1) + drop(102, 44, .8) + drop(206, 66, 1.0)
    return ps


def f_gugur(lines):
    ps = card(40, 66, 44, 64, RED, -32) + card(216, 66, 44, 64, YEL, 28) + card(40, 192, 44, 64, GRN, 40) + card(216, 192, 44, 64, BLU, -34)
    d, L = burst(128, 128, 116, 88, 2.4, 11, 10, 24, 12, 41, boost=((1, 10), (6, 8)), lean=.12)
    ps.append(part(d, BROWN, 8))
    ps.append(part(line((96, 50), (108, 70), (98, 84)), NONE, 5, GOLD_DARK, halo=False))
    ps += words(lines, 128, 130, 204, 104, True, maxsize=100, fill=GOLD_LIGHT)
    ps.append(part(line((150, 204), (162, 188), (154, 176)), NONE, 5, GOLD_DARK, halo=False))
    return ps


def f_gaskeun(lines):
    d, L = burst(140, 128, 100, 92, 2.3, 13, 14, 30, 14, 23, boost=((0, 12), (6, 10)), lean=-.12)
    ps = [part(d, GRN, 8)]
    inner, _ = burst(140, 128, 86, 78, 2.3, 13, 7, 15, 8, 23, boost=((0, 6), (6, 5)), lean=-.12, rt=3, rn=6)
    ps.append(part(inner, mix(GRN, PAPER, .3), 0, halo=False))
    ps += words(lines, 140, 128, 156, 124, False, maxsize=84)
    ps += [part(line((10, 100), (30, 100)), NONE, 10), part(line((4, 128), (24, 128)), NONE, 10), part(line((10, 156), (30, 156)), NONE, 10)]
    return ps


def f_zonk(lines):
    pts = [(14, 128), (70, 46), (244, 46), (244, 210), (70, 210)]
    ps = [part(poly(pts, 12), BLU, 8, tf=R(-7, 128, 130))]
    ps += words(lines, 152, 130, 164, 96, True, tf=R(-7, 128, 130), maxsize=60)
    ps += drop(200, 40, 1.0)
    return ps


def f_wkwk(lines):
    k = len(lines)
    pts = [(24, 60), (232, 60), (232, 176), (104, 176), (58, 224), (62, 176), (24, 176)]
    ps = [part(poly(pts, [26, 26, 26, 10, 6, 6, 26]), YEL, 8, tf=R(5, 128, 128))]
    ps += words(lines, 128, 118, 184, 80, False, tf=R(5, 128, 128), maxsize=72)
    ps += drop(30, 40, .9, LBLU) + drop(224, 36, .9, LBLU)
    return ps


def f_aduh(lines):
    d, L = burst(128, 128, 96, 96, 2.5, 17, 12, 30, 12, 8, boost=((4, 14),), lean=-.06)
    ps = [part(d, RED, 8)]
    ps += words(lines, 128, 128, 140, 70, True, maxsize=52)
    ps += [sparkle(40, 48, 15, GOLD_LIGHT), sparkle(216, 190, 13, GOLD_LIGHT), sparkle(222, 40, 10, GOLD_LIGHT)]
    ps.append(part(rrect(166, 20, 74, 28, 10), GOLD_LIGHT, 6, tf=R(38, 203, 34)))
    ps.append(part(circle(194, 28, 3), COFFEE, 0, halo=False, tf=R(38, 203, 34)))
    ps.append(part(circle(212, 40, 3), COFFEE, 0, halo=False, tf=R(38, 203, 34)))
    return ps


def f_hore(lines):
    ps = []
    d, L = burst(128, 128, 104, 76, 2.4, 14, 10, 26, 12, 17, boost=((3, 10),), lean=.1)
    ps.append(part(d, GOLD, 8))
    inner, _ = burst(128, 128, 90, 62, 2.4, 14, 6, 13, 8, 17, boost=((3, 5),), lean=.1, rt=3, rn=6)
    ps.append(part(inner, GOLD_LIGHT, 0, halo=False))
    ps += words(lines, 128, 128, 170, 92, False, maxsize=84)
    cols = [RED, BLU, GRN, YEL]
    # confetti sits above and below the word only, never on the text row
    spots = [(30, 44, 0, 24), (84, 22, 1, 40), (150, 14, 3, 0), (200, 28, 2, 70), (236, 56, 3, 10), (230, 204, 1, 20), (176, 236, 3, 33),
             (112, 240, 0, 55), (60, 228, 2, 0), (22, 204, 0, 62)]
    for i, (x, y, c, rot) in enumerate(spots):
        t = i % 3
        if t == 0:
            ps.append(part(rrect(x - 12, y - 6, 24, 12, 3), cols[c], 5, tf=R(rot, x, y)))
        elif t == 1:
            ps.append(part(circle(x, y, 8), cols[c], 5))
        else:
            ps.append(part(poly([(x, y - 11), (x + 10, y + 8), (x - 10, y + 8)], 2), cols[c], 5, tf=R(rot, x, y)))
    return ps


def f_sabar(lines):
    pts = [(128 + 108 * math.cos(math.radians(22.5 + 45 * i)), 128 + 108 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    ps = [part(poly(pts, 12), RED, 8)]
    inn = [(128 + 94 * math.cos(math.radians(22.5 + 45 * i)), 128 + 94 * math.sin(math.radians(22.5 + 45 * i))) for i in range(8)]
    ps.append(part(poly(inn, 8), NONE, 5, PAPER, halo=False))
    ps += words(lines, 128, 128, 150, 100, True, maxsize=58)
    return ps


def f_halo(lines):
    pts = [(20, 40), (236, 40), (236, 170), (150, 170), (84, 224), (96, 170), (20, 170)]
    ps = [part(poly(pts, [30, 30, 30, 8, 6, 8, 30]), GRN, 8, tf=R(-3, 128, 128))]
    ps += words(lines, 128, 105, 190, 80, False, tf=R(-3, 128, 128), maxsize=70)
    ps += [sparkle(214, 30, 14), sparkle(30, 206, 11)]
    return ps


def f_maaf(lines):
    tf = R(-4, 128, 130)
    ps = [part(rrect(22, 44, 212, 150, 26), BLU, 8, tf=tf),
          part(rrect(36, 58, 184, 122, 16), NONE, 4, PAPER, halo=False, tf=tf, dash="3 9")]
    ps += words(lines, 128, 120, 170, 90, True, tf=tf, maxsize=52)
    ps.append(part(rrect(24, 26, 60, 22, 4), GOLD_LIGHT, 5, tf=R(-24, 54, 37)))
    ps.append(part(rrect(172, 188, 60, 22, 4), GOLD_LIGHT, 5, tf=R(-24, 202, 199)))
    ps += drop(232, 30, 1.0) + drop(204, 14, .7)
    return ps


def f_lagi(lines):
    ps = card(76, 80, 70, 98, RED, -24) + card(180, 80, 70, 98, YEL, 24) + card(128, 66, 70, 98, GRN, 0)
    ps.append(part(rrect(16, 114, 224, 108, 22), BROWN, 8))
    ps.append(part(rrect(28, 126, 200, 84, 12), NONE, 4, GOLD, halo=False))
    ps += words(lines, 128, 168, 176, 60, False, maxsize=50, fill=GOLD_LIGHT)
    return ps


def f_malam(lines):
    ps = [part(scallop(116, 138, 100, 60, 5.0, 16, .7), BLU, 8)]   # scalloped rounded rectangle (cloud), not an oval
    ps += words(lines, 116, 140, 172, 70, True, maxsize=52)
    for (x, y, s) in ((196, 78, 58), (226, 42, 40)):
        d, _ = text_outline("bungee", "Z", s, x, y, "middle")
        ps += [part(d, NONE, 9, INK), part(d, PAPER, 0, halo=False)]
    ps += [sparkle(40, 50, 17, GOLD_LIGHT), sparkle(92, 26, 10, GOLD_LIGHT)]
    ps.append(glyph("suit_laut", 40, 214, 34, YEL)) if False else None
    return [p for p in ps if p]


def f_nyaris(lines):
    d = "M128 14C152 66 222 98 222 160C222 206 182 238 128 238C74 238 34 206 34 160C34 98 104 66 128 14Z"
    ps = [part(d, LBLU, 8)]
    ps.append(part("M66 168C62 148 72 126 92 108", NONE, 8, PAPER, halo=False))
    ps += words(lines, 128, 170, 140, 62, False, maxsize=54)
    ps += [part(line((200, 18), (212, 8)), NONE, 6), part(line((220, 38), (236, 34)), NONE, 6)]
    return ps


# ----------------------------------------------------------------------------- catalogue
def PR(art, fill, **kw):
    return pic_ribbon(getattr(A, art), fill, **kw)


def pic_only(artname, tilt=0):
    return lambda lines: group(place(getattr(A, artname)(), 0, 0, 200, 188, 128, 26), R(tilt, 128, 120)) if tilt else place(getattr(A, artname)(), 0, 0, 200, 188, 128, 26)


# id: (pack, builder, (id lines), (en lines), label_id, label_en, trigger)
S = [
    # ---- Reaksi main
    ("kena", "reaksi", lambda: A.art_stack_plus("+10"), None, None, "Kena tumpukan +10", "Hit by a +10 stack", "You receive a large stacked draw penalty"),
    ("tumpuk", "reaksi", f_tumpuk, ["TUMPUK!"], ["STACK", "IT!"], "Tumpuk lagi!", "Stack it on!", "You or an opponent stacks a draw card onward"),
    ("lewat", "reaksi", PR("art_skip", YEL, tilt=-3, style="point"), ["LEWAT!"], ["SKIP!"], "Kena lewat", "Skipped", "You are skipped"),
    ("balik", "reaksi", PR("art_reverse", GRN, tilt=3, style="slant"), ["BALIK!"], ["REVERSE"], "Arah dibalik", "Direction reversed", "A reverse card is played"),
    ("satu", "reaksi", PR("art_card_one", RED, tilt=-4, style="plaque"), ["TINGGAL", "SATU!"], ["LAST", "CARD!"], "Tinggal satu kartu", "One card left", "Player is down to one card"),
    ("menang", "reaksi", PR("art_crown", RED, tilt=-2, art_tilt=5), ["MENANG!"], ["WIN!"], "Menang", "Winner", "You win the round"),
    ("kalah", "reaksi", PR("art_card_sad", BLU, tilt=4, style="slant"), ["KALAH!"], ["LOST!"], "Kalah", "Lost", "You lose the round"),
    ("gugur", "reaksi", f_gugur, ["GUGUR!"], ["OUT!"], "Gugur", "Eliminated", "A player is eliminated by Mercy overflow"),
    ("nyaris", "reaksi", f_nyaris, ["FIUH!"], ["PHEW!"], "Fiuh, nyaris", "Phew, close call", "Survived a close call"),
    ("hoki", "reaksi", PR("art_clover", GRN, tilt=-3), ["HOKI!"], ["LUCKY!"], "Hoki", "Lucky", "A lucky draw or perfect card"),
    ("ampun", "reaksi", f_ampun, ["AMPUN!"], ["MERCY!"], "Ampun", "Mercy", "Hit hard, begging for mercy"),
    ("warna", "reaksi", lambda: A.art_pinwheel_card(), None, None, "Ganti warna", "Colour change", "A wild card is played"),
    # ---- Ngobrol warung
    ("halo", "ngobrol", f_halo, ["HALO!"], ["HI!"], "Halo", "Hi", "Greeting when the match starts"),
    ("gg", "ngobrol", PR("art_cards_cross", YEL, tilt=-3, style="plaque"), ["MAIN", "BAGUS!"], ["GOOD", "GAME!"], "Main bagus", "Good game", "End of match"),
    ("makasih", "ngobrol", PR("art_flower", RED, tilt=3), ["MAKASIH"], ["THANKS"], "Makasih", "Thanks", "Thanking a player"),
    ("maaf", "ngobrol", f_maaf, ["MAAF", "YA!"], ["SORRY!"], "Maaf ya", "Sorry", "Apologising after a hard hit"),
    ("buruan", "ngobrol", PR("art_clock", BLU, tilt=-3, style="point"), ["BURUAN!"], ["HURRY!"], "Buruan", "Hurry up", "Nudge a slow player"),
    ("bentar", "ngobrol", PR("art_hourglass", GRN, tilt=3, style="slant"), ["BENTAR", "YA!"], ["BRB!"], "Bentar ya", "Be right back", "Asking for a moment"),
    ("ketawa", "ngobrol", lambda: place(A.art_face_laugh(), 0, 0, 200, 190, 128, 26), None, None, "Ketawa", "Laughing", "Something funny happened"),
    ("keren", "ngobrol", PR("art_medal", YEL, tilt=-3), ["KEREN!"], ["WELL", "PLAYED"], "Keren", "Well played", "Compliment a good move"),
    ("lagi", "ngobrol", f_lagi, ["LAGI?"], ["AGAIN?"], "Main lagi?", "Rematch?", "Ask for a rematch"),
    ("malam", "ngobrol", f_malam, ["MALAM!"], ["NIGHT!"], "Selamat malam", "Good night", "Leaving the table"),
    # ---- Usil
    ("sabar", "usil", f_sabar, ["SABAR", "YA!"], ["HOLD", "ON!"], "Sabar ya", "Be patient", "Teasing a player about to be hit"),
    ("kasihan", "usil", PR("art_heart_broken", RED, tilt=-4, style="point"), ["KASIHAN"], ["POOR", "YOU"], "Kasihan", "Poor you", "Friendly sympathy after a bad draw"),
    ("gaskeun", "usil", f_gaskeun, ["GAS", "KEUN!"], ["LET'S", "GO!"], "Gaskeun", "Let's go", "Hype before a big play"),
    ("mantap", "usil", PR("art_thumb", GRN, tilt=3, style="plaque"), ["MANTAP!"], ["NICE!"], "Mantap", "Nice", "Praise a clever play"),
    ("santuy", "usil", PR("art_stool", RED, tilt=-3), ["SANTUY"], ["CHILL"], "Santuy", "Chill", "Staying relaxed under pressure"),
    ("wkwk", "usil", f_wkwk, ["WKWK"], ["LOL"], "Wkwk", "LOL", "Laughing at a funny moment"),
    ("aduh", "usil", f_aduh, ["ADUH!"], ["OUCH!"], "Aduh", "Ouch", "Taking a painful card"),
    ("zonk", "usil", f_zonk, ["ZONK!"], ["NOPE!"], "Zonk", "Nope", "Unlucky draw or a missed chance"),
    ("ngopi", "usil", PR("art_kopi", BROWN, tilt=-3, style="plaque"), ["NGOPI", "DULU"], ["COFFEE", "BREAK"], "Ngopi dulu", "Coffee break", "Taking a short break"),
    ("panas", "usil", PR("art_flame", RED, tilt=3, style="point"), ["PANAS!"], ["ON", "FIRE!"], "Panas", "On fire", "A hot streak or tense match"),
    ("hore", "usil", f_hore, ["HORE!"], ["YAY!"], "Hore", "Yay", "Celebration"),
]
PACKS = [("reaksi", "Reaksi main", "Game reactions"), ("ngobrol", "Ngobrol warung", "Table talk"), ("usil", "Usil", "Playful teasing")]


def normalise(parts, title, target=246.0):
    """Render once, measure the alpha bbox, then scale/centre the whole sticker (border included) into the 256 box."""
    from PIL import Image
    import tempfile
    svg0 = render(parts, title, vb="-128 -128 512 512", size=512)
    with tempfile.TemporaryDirectory() as td:
        f, p = Path(td) / "a.svg", Path(td) / "a.png"
        f.write_text(svg0)
        render_svg(f, p, width=1024)
        bb = Image.open(p).convert("RGBA").split()[3].point(lambda v: 255 if v > 8 else 0).getbbox()
    x0, y0, x1, y1 = (v / 2 - 128 for v in bb)
    k = max(0.7, min(target / (x1 - x0), target / (y1 - y0), 1.4))
    tx, ty = 128 - k * (x0 + x1) / 2, 128 - k * (y0 + y1) / 2
    return render(parts, title, f"translate({fmt(tx, 2)} {fmt(ty, 2)}) scale({fmt(k, 4)})")


def build():
    SRC.mkdir(parents=True, exist_ok=True)
    for f in SRC.glob("*.svg"):
        f.unlink()
    items = []
    for sid, pack, fn, tid, ten, lab_id, lab_en, trig in S:
        if tid is None:
            variants = [("", fn())]
            locs = [None]
        else:
            variants = [("_id", fn(tid)), ("_en", fn(ten))]
        for suf, parts in variants:
            fid = sid + suf
            lang = suf[1:] if suf else "any"
            title = " ".join((tid if suf == "_id" else ten) if tid else [lab_en])
            svg = normalise(parts, title)
            (SRC / f"{fid}.svg").write_text(svg)
            items.append(dict(file=fid, id=sid, pack=pack, locale=lang, label_id=lab_id, label_en=lab_en, trigger=trig, bytes=len(svg.encode())))
    return items


def rasterise(items, size):
    from PIL import Image
    tmp = OUT / "_tmp"
    tmp.mkdir(exist_ok=True)
    ims = {}
    for it in items:
        p = tmp / f"{it['file']}_{size}.png"
        render_svg(SRC / f"{it['file']}.svg", p, width=size)
        ims[it["file"]] = Image.open(p).convert("RGBA")
    return ims, tmp


def atlas(items):
    from PIL import Image
    ims, tmp = rasterise(items, 240)
    sheet = Image.new("RGBA", (2048, 2048), (0, 0, 0, 0))
    meta = []
    for i, it in enumerate(items):
        col, row = i % 8, i // 8
        x, y = col * 256 + 8, row * 256 + 8
        sheet.alpha_composite(ims[it["file"]], (x, y))
        meta.append(dict(file=it["file"], id=it["id"], pack=it["pack"], locale=it["locale"], rect=[x, y, 240, 240],
                         cell=[col * 256, row * 256, 256, 256], label_id=it["label_id"], label_en=it["label_en"]))
    assert len(items) <= 64, len(items)
    sheet.save(OUT / "sticker_atlas.png", optimize=True)
    (OUT / "sticker_atlas.json").write_text(json.dumps(dict(
        image="sticker_atlas.png", ktx2="sticker_atlas.ktx2", size=[2048, 2048], cell=256, sticker_size=240, gutter=8,
        premultiplied=False, stickers=meta), indent=1, ensure_ascii=False))
    ok = "skipped"
    if shutil.which("basisu"):
        r = subprocess.run(["basisu", "-ktx2", "-uastc", "-mipmap", str(OUT / "sticker_atlas.png"), "-output_file", str(OUT / "sticker_atlas.ktx2")],
                           capture_output=True, text=True)
        ok = "ok" if r.returncode == 0 and (OUT / "sticker_atlas.ktx2").exists() else "FAILED: " + r.stdout[-300:] + r.stderr[-300:]
    shutil.rmtree(tmp)
    return ok


def manifest(items):
    packs = []
    for pid, name_id, name_en in PACKS:
        st = []
        for sid, pack, fn, tid, ten, lab_id, lab_en, trig in S:
            if pack == pid:
                st.append(dict(id=sid, text_id=" ".join(tid) if tid else None, text_en=" ".join(ten) if ten else None,
                               label_id=lab_id, label_en=lab_en, trigger=trig,
                               files=[it["file"] + ".svg" for it in items if it["id"] == sid]))
        packs.append(dict(id=pid, name_id=name_id, name_en=name_en, stickers=st))
    (OUT / "stickers.json").write_text(json.dumps(dict(version=1, viewBox=256, packs=packs), indent=1, ensure_ascii=False))


def previews(items):
    from PIL import Image, ImageDraw, ImageFont
    sizes = {"all": 128, "small": 64}
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 20)
    for key, sz in sizes.items():
        ims, tmp = rasterise(items, sz)
        pad = 6
        cols = 8 if key == "all" else 16
        panels = ("#FAF3E7", "#5A4636") if key == "all" else ("#FAF3E7", "#5A4636")
        pw = cols * (sz + pad) + pad
        rows_total, blocks = 0, []
        for pid, name_id, _ in PACKS:
            its = [it for it in items if it["pack"] == pid]
            rows = (len(its) + cols - 1) // cols
            blocks.append((name_id, its, rows))
        H = 40 + sum(30 + r * (sz + pad) + 10 for _, _, r in blocks)
        W = pw * 2 if key == "all" else pw
        im = Image.new("RGB", (W, H * (1 if key == "all" else 2)), "#FAF3E7")
        d = ImageDraw.Draw(im)
        for pi, bg in enumerate(panels):
            if key == "small" and pi == 1:
                oy = H
            else:
                oy = 0
            ox = pi * pw if key == "all" else 0
            d.rectangle([ox, oy, ox + pw, oy + H], fill=bg)
            y = oy + 12
            d.text((ox + 10, y), f"Stickers {sz}px  ({'paper' if pi == 0 else 'warung brown'})", font=f, fill=INK if pi == 0 else PAPER)
            y += 28
            for name_id, its, rows in blocks:
                d.text((ox + 10, y), name_id, font=f, fill=INK if pi == 0 else GOLD_LIGHT)
                y += 30
                for i, it in enumerate(its):
                    cx_, cy_ = ox + pad + (i % cols) * (sz + pad), y + (i // cols) * (sz + pad)
                    g = ims[it["file"]]
                    im.paste(g, (cx_, cy_), g)
                y += rows * (sz + pad) + 10
        im.save(PREVIEW / f"stickers_{key}.png")
        shutil.rmtree(tmp)


def docs(items, atlas_status):
    mx = max(it["bytes"] for it in items)
    n = {pid: len({it["id"] for it in items if it["pack"] == pid}) for pid, _, _ in PACKS}
    upsert_section(ROOT / "STATE.md", "stickers:state", f"""## Stickers (chat/emote pack, added 2026-12-04, not in BRIEF)
Regenerate: `.venv/bin/python -I scripts/stickers_build.py` (library: stickers_lib.py, drawings: stickers_art.py).
Done: {sum(n.values())} stickers ({n}), {len(items)} SVG files in `stickers/src/` (max {mx} bytes), atlas 2048 px + json, KTX2 {atlas_status}, `stickers/stickers.json`, previews `preview/stickers_all.png`, `preview/stickers_small.png`.""")
    upsert_section(ROOT / "DECISIONS.md", "stickers:decisions", """## Stickers
- **Die-cut look:** every sticker is the union of its parts, each stroked twice (ink edge 3 u outside a paper border 10 u) so the silhouette follows the art; border width stays constant under scaled artwork.
- **Types:** text bursts / plaques / bubbles / octagon / tag / drop with different silhouettes, pictorial stickers (stack+N, wild card, laughing face), picture+banner combos (four banner shapes: V-notched ribbon, pointed, slanted, plaque). Bungee text converted to outlines; paper letters with ink outline on red/blue/brown fields, ink letters on gold/yellow/green.
- **Locale:** text stickers ship `_id` / `_en` with the same silhouette; text-free ones are single files. Casual Indonesian: TOBAT replaced by ZONK/NOPE (avoid religious vocabulary), PATIENCE replaced by HOLD ON! for legibility (label_en still says "Be patient").
- **Atlas:** 8x8 cells of 256 px, stickers drawn 240 px with 8 px transparent gutter (63 of 64 cells used). Straight alpha. KTX2 via basisu UASTC + mipmaps; a 240 px sticker in a 256 cell means mip levels bleed across the gutter only at the lowest mips: sample with the json `rect`.
- **Accessibility:** json carries `label_id` / `label_en` per sticker; each SVG has a <title>.
- **Skin tone:** hand and face use Kunyit yellow (neutral cartoon yellow), no likeness.""")
    upsert_section(ROOT / "QA.md", "stickers:qa", "## Stickers\n\n| File | Bytes | Budget 30000 |\n|---|---:|---|\n" +
                   "\n".join(f"| `stickers/src/{it['file']}.svg` | {it['bytes']} | {'PASS' if it['bytes'] <= 30000 else 'FAIL'} |" for it in items)
                   + f"\n\nAtlas KTX2: {atlas_status}.")


def main():
    items = build()
    st = atlas(items)
    manifest(items)
    previews(items)
    docs(items, st)
    print(len({i['id'] for i in items}), "stickers", len(items), "files; max bytes", max(i["bytes"] for i in items), "; ktx2", st)


if __name__ == "__main__":
    main()
