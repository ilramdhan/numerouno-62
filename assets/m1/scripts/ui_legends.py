"""ui/card_legend_{nomercy,expansion,allwild}.png - 1080 x 1920 tutorial sheets (paper, tidy grid).

Every special card of the mode at >= 200 px wide with its name, a one-line Indonesian explanation and a
smaller English line (Plus Jakarta Sans, outlined). Explanations only restate BRIEF 3.2 meanings.
`card_legend_nomercy.png` is the index sheet (card + name only); the rules are on `_1` / `_2`.
Faces come from cardlib at run time. Also writes preview/ui_legends.png.
Run: .venv/bin/python -I scripts/ui_legends.py
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import PREVIEW, ROOT, render_svg, svg_wrap, text_outline, text_width  # noqa: E402
from PIL import Image, ImageFilter  # noqa: E402

OUT = ROOT / "ui"
W, H = 1080, 1920
INK, PAPER, PANEL, GOLD = cl.INK, cl.PAPER, cl.PANEL, cl.GOLD
GOLD_D = cl.GOLD_DARK
TMP = Path(tempfile.mkdtemp())

# key: (name, Indonesian, English)
C = {
    "skip_red": ("Lewati", "Pemain berikutnya dilewati.", "Next player is skipped."),
    "reverse_blue": ("Balik Arah", "Arah main berbalik.", "Direction flips."),
    "draw2_yellow": ("Ambil 2", "Pemain berikutnya ambil 2 kartu.", "Next player draws 2."),
    "draw4_green": ("Ambil 4", "Pemain berikutnya ambil 4 kartu.", "Next player draws 4."),
    "skipAll_red": ("Lewati Semua", "Semua dilewati, kamu main lagi.", "All skipped, you go again."),
    "discardAll_blue": ("Buang Semua", "Buang semua kartu warna ini.", "Discard all of this colour."),
    "n10_yellow": ("Sepuluh", "Main lagi.", "Play again."),
    "n7_green_swap": ("Tujuh Tukar", "Tukar kartu di tangan.", "Swap hands."),
    "n0_red_rotate": ("Nol Putar", "Putar kartu di tangan.", "Rotate hands."),
    "wild": ("Liar", "Pilih warna.", "Choose a colour."),
    "wildDraw4": ("Liar +4", "Pilih warna, berikutnya ambil 4.", "Pick a colour, next draws 4."),
    "wildRevDraw4": ("Balik +4", "Balik arah, berikutnya ambil 4.", "Reverse, next draws 4."),
    "wildDraw6": ("Liar +6", "Pemain berikutnya ambil 6 kartu.", "Next player draws 6."),
    "wildDraw10": ("Liar +10", "Pemain berikutnya ambil 10 kartu.", "Next player draws 10."),
    "wildRoulette": ("Roulette", "Buka kartu sampai warna muncul.", "Flips until colour appears."),
    "wildDiscardAll": ("Buang Liar", "Buang semua kartu warna pilihan.", "Discard one named colour."),
    "wildRevDraw8": ("Balik +8", "Balik arah, berikutnya ambil 8.", "Reverse, next draws 8."),
    "wildFinalAttack": ("Serangan Akhir", "Pilih warna, lalu buka seluruh tanganmu. Pemain berikutnya dilewati dan ambil 1 kartu per kartu Aksi/Liar yang kamu buka. 7 atau lebih: dia ambil 25, pemain lain ambil 5.", "Choose a colour and reveal your hand. The next player is skipped and draws 1 per Action/Wild you show. 7 or more: they draw 25, everyone else draws 5."),
    "wildSuddenDeath": ("Mati Mendadak", "Pilih warna. Semua pemain, termasuk kamu, ambil kartu sampai memegang 24.", "Choose a colour. Everyone, including you, draws until holding 24."),
    "coinNoMercy": ("Koin Tanpa Ampun", "Sekali per permainan, di giliranmu: gandakan penalti kartu Ambil yang kamu mainkan.", "Once per game, on your turn: double the penalty of a Draw card you play."),
    "coinMercy": ("Koin Ampun", "Sekali per permainan: buang seluruh tanganmu dan ambil 7 kartu baru. Bisa dipakai tepat saat kamu akan gugur.", "Once per game: discard your whole hand and draw 7 new cards. Works even at the moment you would be knocked out."),
    "awWild": ("Liar Biasa", "Pilih warna.", "Choose a colour."),
    "awReverse": ("Balik", "Arah main berbalik.", "Direction flips."),
    "awSkip": ("Lewati", "Pemain berikutnya dilewati.", "Next player is skipped."),
    "awSkipTwo": ("Lewati Dua", "Lewati dua pemain.", "Skip two players."),
    "awDraw2": ("Ambil 2", "Pemain berikutnya ambil 2 kartu.", "Next player draws 2."),
    "awDraw4": ("Ambil 4", "Pemain berikutnya ambil 4 kartu.", "Next player draws 4."),
    "awTargetDraw2": ("Sasaran +2", "Lawan pilihanmu ambil 2 kartu.", "A chosen opponent draws 2."),
    "awSwap": ("Tukar Tangan", "Tukar kartu dengan pemain pilihan.", "Swap hands with a chosen player."),
}
SHEETS = {
    "nomercy": dict(title="Tanpa Ampun", sub="Daftar kartu spesial", sub_en="Special card index", cols=4, grid=[
        "skip_red", "reverse_blue", "draw2_yellow", "draw4_green", "skipAll_red", "discardAll_blue", "n10_yellow", "n7_green_swap",
        "n0_red_rotate", "wild", "wildDraw4", "wildRevDraw4", "wildDraw6", "wildDraw10", "wildRoulette", "wildDiscardAll"]),
    "nomercy_1": dict(title="Tanpa Ampun", sub="Kartu aksi warna", sub_en="Colour action cards", cols=2, grid=[
        "skip_red", "reverse_blue", "draw2_yellow", "draw4_green", "skipAll_red", "discardAll_blue", "n10_yellow", "n7_green_swap",
        "n0_red_rotate"]),
    "nomercy_2": dict(title="Tanpa Ampun", sub="Kartu liar", sub_en="Wild cards", cols=2, grid=[
        "wild", "wildDraw4", "wildRevDraw4", "wildDraw6", "wildDraw10", "wildRoulette", "wildDiscardAll"]),
    "expansion": dict(title="Tanpa Ampun + Ekspansi", sub="Kartu tambahan", sub_en="Extra cards", cols=1,
                      note=("Tiap pemain memilih sisi koin di awal permainan.", "Each player picks a coin side at the start of the game."), grid=[
        "wildRevDraw8", "wildFinalAttack", "wildSuddenDeath", "coinNoMercy", "coinMercy"]),
    "allwild": dict(title="Semua Liar", sub="Kartu spesial", sub_en="Special cards", cols=2, grid=[
        "awWild", "awReverse", "awSkip", "awSkipTwo", "awDraw2", "awDraw4", "awTargetDraw2", "awSwap"]),
}


def wrap(font, text, size, maxw):
    """Balanced wrap: the fewest lines that fit, then the split with the narrowest widest line; never a lone
    short word on the last line when another split exists."""
    ws = text.split()
    wd = lambda a_, b_: text_width(font, " ".join(ws[a_:b_]), size)  # noqa: E731
    n = len(ws)
    best = {}

    def solve(i, k):
        """Best split of ws[i:] into exactly k lines -> (cost, lines) or None."""
        if (i, k) in best:
            return best[(i, k)]
        res = None
        if k == 1:
            w = wd(i, n)
            if w <= maxw or n - i == 1:
                orphan = 0.35 * maxw if (n - i == 1 and len(ws[i]) < 9 and i > 0) else 0
                res = (w + orphan, [" ".join(ws[i:])])
        else:
            for j in range(i + 1, n - k + 2):
                w = wd(i, j)
                if w > maxw and j > i + 1:
                    break
                sub = solve(j, k - 1)
                if sub and (res is None or max(w, sub[0]) < res[0]):
                    res = (max(w, sub[0]), [" ".join(ws[i:j])] + sub[1])
        best[(i, k)] = res
        return res

    for k in range(1, n + 1):
        best.clear()
        r = solve(0, k)
        if r:
            return r[1]
    return [text]


class Txt:
    def __init__(self):
        self.parts = []

    def add(self, font, text, size, x, y, fill, anchor="start", tracking=0.0):
        d, _ = text_outline(font, text, size, x, y, anchor, tracking)
        self.parts.append(f'<path d="{d}" fill="{fill}"/>')

    def block(self, font, text, size, x, y, maxw, fill, lh=1.28, anchor="start", maxlines=9):
        ls = wrap(font, text, size, maxw)
        for i, ln in enumerate(ls):
            self.add(font, ln, size, x, y + i * size * lh, fill, anchor)
        return y + len(ls) * size * lh

    def layer(self):
        f = TMP / "t.svg"
        f.write_text(svg_wrap("".join(self.parts), W, H))
        render_svg(f, TMP / "t.png", width=W, height=H)
        return Image.open(TMP / "t.png").convert("RGBA")


def rr(d, box, r, fill, outline=None, width=0):
    d.rounded_rectangle(box, r, fill=fill, outline=outline, width=width)


def card_img(key, w):
    return cl.face_png(key, w * 2).resize((w, round(w * cl.H / cl.W)), Image.LANCZOS)


def shadow(im, img, x, y):
    sh = Image.new("RGBA", im.size, (0, 0, 0, 0))
    blob = Image.new("RGBA", img.size, (59, 51, 44, 0))
    blob.putalpha(img.split()[3].point(lambda v: int(v * 0.35)))
    sh.paste(blob, (x + 4, y + 10), blob)
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))


def header(im, t, sheet):
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    rr(d, (0, 0, W, 160), 0, INK)
    d.rectangle((0, 160, W, 166), fill=GOLD)
    # truntum-ish dots on the header band
    for i in range(0, W, 54):
        for j, y in enumerate((14, 146)):
            d.ellipse((i + 27 * j - 3, y - 3, i + 27 * j + 3, y + 3), fill="#5A4E44")
    fs = 84 if len(sheet["title"]) < 16 else 70
    t.add("baloo800", sheet["title"], fs, W / 2, 80 + (0 if fs == 84 else -4), PAPER, "middle")
    t.add("jakarta700", f'{sheet["sub"]}  ·  {sheet["sub_en"]}', 28, W / 2, 136, GOLD, "middle", 0.02)


def grid4(im, t, sheet):
    """Index sheet: 4 x 4 cards with their names only (nothing smaller than 30 px)."""
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    top, bot = 196, 1896
    cw, gap, mx, cardw = 250, 12, 22, 226
    rgap = 16
    rh = (bot - top - 3 * rgap) / 4
    for i, k in enumerate(sheet["grid"]):
        r, c = divmod(i, 4)
        x0, y0 = mx + c * (cw + gap), top + r * (rh + rgap)
        rr(d, (x0, y0, x0 + cw, y0 + rh), 24, PANEL)
        img = card_img(k, cardw)
        cx = int(x0 + (cw - cardw) / 2)
        cy = int(y0) + 14
        shadow(im, img, cx, cy)
        im.alpha_composite(img, (cx, cy))
        name = C[k][0]
        ty = cy + img.height + (y0 + rh - cy - img.height) / 2 + 11
        t.add("jakarta700", name, 32, x0 + cw / 2, ty, INK, "middle")


def rows(im, t, sheet):
    from PIL import ImageDraw
    d = ImageDraw.Draw(im)
    n = len(sheet["grid"])
    cols = sheet["cols"]
    nrows = -(-n // cols)
    top, bot = 196, 1896
    note = sheet.get("note")
    if note:
        rr(d, (24, top, W - 24, top + 104), 22, "#FBE2A7", GOLD_D, 3)
        t.add("jakarta700", note[0], 28, W / 2, top + 42, INK, "middle")
        t.add("jakarta400", note[1], 23, W / 2, top + 80, "#5A4E44", "middle")
        top += 122
    mx, gut, pad, gapx = 24, 16, 16, 18
    pitch = (bot - top + gut) / nrows
    h = pitch - gut
    cw1 = (W - 2 * mx - (cols - 1) * gut) / cols
    cwid = 200
    tw0 = cw1 - pad - cwid - gapx - 14
    for ns, is_, es in ((40, 32, 26), (38, 30, 25), (36, 29, 24), (34, 28, 23), (34, 27, 22), (30, 25, 21)):
        if cols == 2 and (ns, is_, es) != (34, 27, 22):
            continue
        worst = 0
        for k in sheet["grid"]:
            name, idt, en = C[k]
            worst = max(worst, ns * 1.3 + len(wrap("jakarta600", idt, is_, tw0)) * is_ * 1.28 + 12
                        + len(wrap("jakarta400", en, es, tw0)) * es * 1.28)
        if worst <= h - 20:
            break
    print(sheet["title"], "text sizes", ns, is_, es, "worst", round(worst), "of", round(h))

    def blockh(k, tw):
        name, idt, en = C[k]
        return ns * 1.3 + len(wrap("jakarta600", idt, is_, tw)) * is_ * 1.28 + 12 + len(wrap("jakarta400", en, es, tw)) * es * 1.28

    for r in range(nrows):
        keys = sheet["grid"][r * cols:(r + 1) * cols]
        lone = cols == 2 and len(keys) == 1          # odd last card: one full-width panel instead of a hole
        cw = W - 2 * mx if lone else cw1
        y0 = top + r * pitch
        tws = cw - pad - cwid - gapx - 14
        bh = max(blockh(k, tws) for k in keys)       # one shared text top per row: name baselines line up
        for c, k in enumerate(keys):
            x0 = mx + c * (cw + gut)
            rr(d, (x0, y0, x0 + cw, y0 + h), 26, PANEL)
            img = card_img(k, cwid)
            cy = int(y0 + (h - img.height) / 2)
            shadow(im, img, int(x0) + pad, cy)
            im.alpha_composite(img, (int(x0) + pad, cy))
            name, idt, en = C[k]
            tx = x0 + pad + cwid + gapx
            y = y0 + (h - bh) / 2 + ns
            t.add("jakarta700", name, ns, tx, y, INK)
            y = t.block("jakarta600", idt, is_, tx, y + is_ * 1.5, tws, INK, 1.28)
            t.block("jakarta400", en, es, tx, y + 6, tws, "#5A4E44", 1.28)


def build(mode):
    sheet = SHEETS[mode]
    im = Image.new("RGBA", (W, H), PAPER)
    t = Txt()
    header(im, t, sheet)
    (grid4 if sheet["cols"] == 4 else rows)(im, t, sheet)
    im.alpha_composite(t.layer())
    out = OUT / f"card_legend_{mode}.png"
    im.convert("RGB").save(out, optimize=True)
    return out.stat().st_size


if __name__ == "__main__":
    sizes = {m: build(m) for m in SHEETS}
    print(sizes)
    ims = [Image.open(OUT / f"card_legend_{m}.png").convert("RGB") for m in ("nomercy", "expansion", "allwild")]
    sw, sh = 540, 960
    sheetim = Image.new("RGB", (3 * sw + 4 * 20, sh + 40), (90, 70, 54))
    for i, im in enumerate(ims):
        sheetim.paste(im.resize((sw, sh), Image.LANCZOS), (20 + i * (sw + 20), 20))
    sheetim.save(PREVIEW / "ui_legends.png")
