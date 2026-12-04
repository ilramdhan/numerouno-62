"""Pictorial artwork for stickers. Every art_* returns parts in a 200x200 local box (centre 100,100)."""
import math

from stickers_lib import *  # noqa: F401,F403


def card(cx, cy, w, h, fill, rot=0, pivot=None, content=(), sw=6):
    px, py = pivot or (cx, cy)
    tf = R(rot, px, py) if rot else ""
    out = [part(rrect(cx - w / 2, cy - h / 2, w, h, w * .13), fill, sw, tf=tf)]
    for c in content:
        out.append(dict(c, tf=(tf + " " + c["tf"]).strip()))
    return out


# ----------------------------------------------------------------------------- pictures
def art_stack_plus(n="+10"):
    ps = []
    ps += card(100, 112, 78, 112, BLU, -24, (100, 190))
    ps += card(100, 112, 78, 112, GRN, 0, (100, 190))
    ps += card(100, 112, 78, 112, YEL, 24, (100, 190))
    ps += card(100, 108, 92, 130, RED, 0, (100, 190), sw=7)
    ps += words([n], 100, 112, 74, 46, onfield=True, maxsize=52)
    ps += [glyph("suit_bara", 68, 58, 15, PAPER)]
    for dx, a in ((-1, 0), (1, 0)):
        pass
    return ps


def art_crown():
    ps = []
    body = poly([(34, 164), (22, 62), (68, 106), (100, 36), (132, 106), (178, 62), (166, 164)], 7)
    ps.append(part(body, YEL, 7))
    # facets: shaded right flank of every point, paper glints on the left flanks
    for pts in ([(100, 44), (128, 108), (100, 132)], [(174, 70), (164, 140), (136, 120)], [(64, 108), (72, 138), (40, 140)]):
        ps.append(part(poly(pts, 3), GOLD, 0, halo=False))
    for a, b in (((36, 86), (40, 124)), ((90, 74), (80, 100))):
        ps.append(part(line(a, b), NONE, 5, PAPER, halo=False))
    ps.append(part(body, NONE, 7, halo=False))
    ps.append(part(rrect(30, 140, 140, 36, 9), GOLD, 7))
    ps.append(part(line((42, 150), (158, 150)), NONE, 4, GOLD_LIGHT, halo=False))
    ps.append(part(poly([(100, 146), (112, 159), (100, 172), (88, 159)], 2), RED, 5, halo=False))
    for x, c in ((58, BLU), (142, GRN)):
        ps.append(part(circle(x, 160, 8), c, 5, halo=False))
    for x, y in ((22, 58), (100, 30), (178, 58)):
        ps.append(part(circle(x, y, 11), PAPER, 6))
    ps += [sparkle(178, 118, 16), sparkle(26, 116, 11), sparkle(150, 20, 10)]
    return ps


def art_hourglass():
    ps = []
    glass = poly([(34, 30), (166, 30), (114, 94), (114, 106), (166, 170), (34, 170), (86, 106), (86, 94)], 8)
    ps.append(part(glass, LBLU, 7))
    ps.append(part(poly([(52, 40), (148, 40), (106, 86), (94, 86)], 4), GOLD, 4, halo=False))
    ps.append(part(poly([(48, 164), (152, 164), (124, 126), (76, 126)], 4), GOLD, 4, halo=False))
    ps.append(part(line((100, 90), (100, 128)), NONE, 4, GOLD_DARK, halo=False))
    ps.append(part(rrect(24, 12, 152, 22, 10), BROWN, 7))
    ps.append(part(rrect(24, 166, 152, 22, 10), BROWN, 7))
    ps.append(part(line((62, 52), (84, 86)), NONE, 5, PAPER, halo=False))
    ps += [sparkle(172, 60, 12)]
    return ps


def art_clock():
    ps = []
    for sgn in (-1, 1):
        a = math.radians(-90 + sgn * 46)
        bx, by = 100 + math.cos(a) * 82, 100 + math.sin(a) * 82
        ps.append(part(circle(bx, by, 22), GOLD, 7))
    ps.append(part(line((100, 22), (100, 36)), NONE, 8))
    for x in (54, 146):
        ps.append(part(rrect(x - 8, 164, 16, 26, 6), BROWN, 6))
    ps.append(part(circle(100, 106, 76), RED, 8))
    ps.append(part(circle(100, 106, 56), PAPER, 6, halo=False))
    for a in range(12):
        t = math.radians(a * 30)
        r0, r1 = (46, 52) if a % 3 == 0 else (49, 52)
        ps.append(part(line((100 + math.sin(t) * r0, 106 - math.cos(t) * r0), (100 + math.sin(t) * r1, 106 - math.cos(t) * r1)), NONE,
                       5 if a % 3 == 0 else 3, halo=False))
    ps.append(part(line((100, 106), (100, 70)), NONE, 8, halo=False))
    ps.append(part(line((100, 106), (126, 118)), NONE, 8, halo=False))
    ps.append(part(circle(100, 106, 6), INK, 0, halo=False))
    for s_ in (-1, 1):
        ps.append(part(line((100 + s_ * 94, 76), (100 + s_ * 104, 66)), NONE, 6))
        ps.append(part(line((100 + s_ * 98, 98), (100 + s_ * 112, 98)), NONE, 6))
    return ps


def art_medal():
    ps = []
    ps.append(part(poly([(56, 10), (96, 10), (118, 100), (78, 100)], 3), BLU, 7))
    ps.append(part(poly([(144, 10), (104, 10), (82, 100), (122, 100)], 3), RED, 7))
    ps.append(part(circle(100, 118), GOLD, 8) if False else part(circle(100, 116, 66), YEL, 8))
    ps.append(part(circle(100, 116, 50), GOLD_LIGHT, 5, halo=False))
    ps.append(glyph("suit_laut", 100, 116, 62, RED))
    ps.append(part(circle(100, 116, 50), NONE, 5, halo=False, dash="2 10"))
    ps += [sparkle(168, 58, 16), sparkle(34, 150, 11)]
    return ps


def art_thumb():
    """Thumbs-up: one fist block with finger creases, thumb rising from behind it, shirt cuff at the wrist."""
    ps = []
    ps.append(part(rrect(10, 104, 52, 82, 9), BLU, 7))
    ps.append(part(line((24, 116), (24, 174)), NONE, 5, PAPER, halo=False))
    ps.append(part(rrect(68, 12, 46, 110, 23), YEL, 7, tf=R(-9, 91, 112)))
    ps.append(part(rrect(50, 92, 130, 98, 28), YEL, 7))
    ps.append(part(line((80, 30), (84, 62)), NONE, 5, PAPER, halo=False, tf=R(-9, 91, 112)))
    for y in (117, 141, 165):
        ps.append(part(line((124, y), (176, y)), NONE, 5, INK, halo=False))
    ps.append(part("M124 104C112 112 112 170 124 180", NONE, 5, INK, halo=False))
    ps.append(part("M66 108C80 122 100 122 116 110", NONE, 5, YEL_E, halo=False))
    ps += [sparkle(166, 40, 15), sparkle(190, 74, 9), sparkle(34, 56, 10)]
    return ps


def art_flame():
    outer = ("M100 8C112 48 166 74 170 130C173 168 142 192 100 192C58 192 28 168 31 128C33 100 52 84 62 62"
             "C68 82 76 90 84 90C80 62 88 36 100 8Z")
    mid = ("M100 70C108 98 140 112 142 142C144 166 124 184 100 184C76 184 58 166 60 142C62 124 74 114 80 100"
           "C84 112 90 116 94 116C92 100 94 84 100 70Z")
    inner = "M100 128C106 142 120 150 120 164C120 176 112 184 100 184C88 184 80 176 80 164C80 154 90 148 100 128Z"
    return [part(outer, RED, 8), part(mid, YEL, 6, halo=False), part(inner, PAPER, 5, halo=False),
            sparkle(164, 40, 13), sparkle(34, 120, 10)]


def art_clover():
    ps = []
    ps += tube("M100 112C110 146 134 168 158 184", 17, GRN_E)
    for k in range(4):
        ps += heart(100, 112 - 17 * 2.55 + 0, 2.55, GRN, 6, tf=R(k * 90, 100, 112))
    ps.append(part(circle(100, 112, 7), GRN_E, 0, halo=False))
    ps += [sparkle(166, 40, 15), sparkle(30, 150, 12), sparkle(38, 40, 9)]
    return ps


def art_flower():
    ps = []
    ps += tube("M100 120C98 150 104 170 100 194", 16, GRN)
    ps.append(part(poly([(100, 176), (140, 150), (150, 176), (118, 190)], 12), GRN, 6))
    for k in range(6):
        a = math.radians(k * 60 - 90)
        ps.append(part(circle(100 + math.cos(a) * 42, 76 + math.sin(a) * 42, 27), RED if k % 2 == 0 else GOLD_LIGHT, 6))
    ps.append(part(circle(100, 76, 25), YEL, 6, halo=False))
    ps += [sparkle(172, 28, 12)]
    return ps


def art_heart_broken():
    s = 5.6
    cx, cy = 100, 96
    zig = [(0, -5), (2.8, -0.5), (-2.2, 4), (3, 8.8), (-1.8, 13), (0, 17)]
    L = [(cx + (x - 0) * s, cy + y * s) for x, y in zig]
    left = [(cx + x * s, cy + y * s) for x, y in [(p[0], p[1]) for p in (heart_pts(0, 0, 1, math.pi, 2 * math.pi, 40))]]
    right = heart_pts(cx, cy, s, 0, math.pi, 40)
    ps = [part(smooth(left + L[::-1]), RED, 7, tf="translate(-9 3) " + R(-8, cx, cy + 17 * s)) if False else None]
    left = heart_pts(cx, cy, s, math.pi, 2 * math.pi, 40)
    ps = [part(smooth(left + L[::-1]), RED, 7, tf="translate(-10 4) " + R(-9, cx, cy + 17 * s)),
          part(smooth(right + L[::-1]), RED, 7, tf="translate(10 -2) " + R(8, cx, cy + 17 * s))]
    ps += drop(160, 150, 1.0, LBLU)
    ps += [sparkle(32, 34, 10, GOLD_LIGHT)]
    return ps


def art_stool():
    """Warung plastic stool, front view (seat slab, apron, two front legs, two back legs, brace) with a glass of kopi on it."""
    ps = []
    for pts in ([(72, 112), (90, 112), (86, 176), (70, 176)], [(110, 112), (128, 112), (130, 176), (114, 176)]):
        ps.append(part(poly(pts, 4), GRN_E, 6))
    ps.append(part(rrect(42, 142, 116, 14, 5), GRN_E, 6))
    for pts in ([(32, 110), (60, 110), (46, 194), (18, 194)], [(140, 110), (168, 110), (182, 194), (154, 194)]):
        ps.append(part(poly(pts, 5), GRN, 7))
    ps.append(part(rrect(28, 100, 144, 22, 8), GRN_E, 6))
    ps.append(part(rrect(16, 72, 168, 38, 15), GRN, 7))
    ps.append(part(line((36, 86), (112, 86)), NONE, 5, PAPER, halo=False))
    # kopi glass standing on the seat
    ps.append(part(poly([(76, 14), (124, 14), (118, 74), (82, 74)], 7), LBLU, 7))
    ps.append(part(poly([(81, 34), (119, 34), (115, 70), (85, 70)], 5), COFFEE, 0, halo=False))
    ps.append(part(poly([(80, 24), (120, 24), (119, 38), (81, 38)], 3), GOLD_LIGHT, 0, halo=False))
    ps.append(part(line((88, 26), (91, 62)), NONE, 4, PAPER, halo=False))
    ps += tube("M90 4C82 -6 98 -14 90 -26", 9, PAPER)
    ps += tube("M110 4C102 -6 118 -14 110 -26", 9, PAPER)
    return group(ps, "translate(0 14) scale(.93) translate(7 0)")


def art_kopi():
    ps = []
    ps.append(part(rrect(26, 168, 148, 22, 11), BROWN, 7))
    ps.append(part(poly([(48, 62), (152, 62), (140, 172), (60, 172)], 12), LBLU, 7))
    ps.append(part(poly([(53, 92), (147, 92), (138, 168), (62, 168)], 8), COFFEE, 0, halo=False))
    ps.append(part(poly([(51, 78), (149, 78), (146, 100), (54, 100)], 6), GOLD_LIGHT, 0, halo=False))
    ps.append(part(line((62, 76), (68, 148)), NONE, 6, PAPER, halo=False))
    ps.append(part("M150 84C186 80 190 138 142 140", NONE, 12, INK))
    ps.append(part("M150 84C186 80 190 138 142 140", NONE, 4, PAPER, halo=False))
    for x, o in ((72, 0), (100, 10), (128, 0)):
        ps += tube(f"M{x} 52C{x - 14} 38 {x + 14} 28 {x} {10 + o}", 11, PAPER)
    return ps


def art_cards_cross():
    ps = []
    ps += card(100, 102, 82, 116, BLU, -22)
    ps += card(100, 102, 82, 116, RED, 22)
    ps += card(100, 100, 82, 116, YEL, 0, content=[glyph("suit_kunyit", 100, 100, 40, INK)])
    ps += [sparkle(168, 36, 13), sparkle(36, 40, 10)]
    return ps


def art_card_one():
    ps = []
    ps += card(100, 108, 106, 150, RED, -8)
    ps.append(part(poly([(100, 72), (132, 108), (100, 146), (68, 108)], 5), PAPER, 5, halo=False, tf=R(-8, 100, 108)))
    ps += words(["1"], 100, 110, 40, 60, onfield=False, tf=R(-8, 100, 108), maxsize=64)
    ps.append(glyph("suit_bara", 68, 52, 15, PAPER, tf=R(-8, 100, 108)))
    ps += [sparkle(172, 40, 13), sparkle(32, 160, 10)]
    return ps


def art_card_sad():
    ps = []
    ps += card(100, 108, 110, 152, BLU, 6)
    face = [part(circle(76, 98, 7), PAPER, 0, halo=False), part(circle(124, 98, 7), PAPER, 0, halo=False),
            part("M72 134Q100 108 128 134", NONE, 7, PAPER, halo=False),
            part(line((62, 82), (88, 90)), NONE, 6, PAPER, halo=False), part(line((138, 82), (112, 90)), NONE, 6, PAPER, halo=False)]
    ps += group(face, R(6, 100, 108))
    ps += drop(150, 118, .9, LBLU)
    ps += [sparkle(168, 36, 0.01)] if False else []
    return ps


def art_skip():
    ps = []
    ps.append(part(circle(100, 100, 86), RED, 8))
    ps.append(part(circle(100, 100, 60), PAPER, 6, halo=False))
    ps.append(part(line((57, 143), (143, 57)), NONE, 26, INK, halo=False))
    ps.append(part(line((57, 143), (143, 57)), NONE, 14, RED, halo=False))
    return ps


def art_reverse():
    ps = []
    ps += card(100, 100, 116, 164, BLU, 0)
    ps += tube("M52 84C52 52 126 50 134 72", 21, PAPER, halo=False)
    ps.append(part(poly([(116, 48), (166, 76), (120, 108)], 5), PAPER, 6, halo=False))
    ps += tube("M148 118C148 150 74 152 66 130", 21, PAPER, halo=False)
    ps.append(part(poly([(84, 144), (34, 124), (80, 92)], 5), PAPER, 6, halo=False))
    return ps


def art_cards_fall():
    ps = []
    ps += card(60, 70, 52, 74, RED, -35)
    ps += card(150, 54, 52, 74, YEL, 25)
    ps += card(162, 140, 52, 74, GRN, 55)
    ps += card(48, 148, 52, 74, BLU, -60)
    return ps


def art_face_laugh():
    ps = []
    ps.append(part(circle(100, 100, 78), YEL, 8))
    ps += [part("M54 80Q68 62 84 80", NONE, 8, INK, halo=False), part("M116 80Q132 62 146 80", NONE, 8, INK, halo=False)]
    ps.append(part("M50 108H150C150 150 126 168 100 168C74 168 50 150 50 108Z", INK, 6, halo=False))
    ps.append(part("M64 154C74 140 126 140 136 154C126 164 74 164 64 154Z", RED, 0, halo=False))
    ps.append(part("M54 110H146V122H54Z", PAPER, 0, halo=False, tf=""))
    ps.append(part(circle(50, 112, 12), RED_E, 0, halo=False)) if False else None
    ps += drop(26, 74, .8, LBLU) + drop(174, 74, .8, LBLU)
    return [p for p in ps if p]


def art_zzz():
    ps = []
    for i, (x, y, s) in enumerate(((50, 140, 70), (100, 96, 52), (140, 58, 38))):
        d, _ = text_outline("bungee", "Z", s, x, y, "middle")
        ps.append(part(d, NONE, 9, INK, halo=True))
        ps.append(part(d, PAPER, 0, halo=False))
    return ps


def art_pinwheel_card():
    ps = []
    ps += card(100, 100, 100, 144, YEL, -18, (100, 190))
    ps += card(100, 100, 100, 144, GRN, 18, (100, 190)) if False else []
    ps += card(100, 100, 106, 150, INK, 4, sw=7, content=[
        part(rrect(100 - 46, 100 - 69, 92, 138, 10), NONE, 3, GOLD, halo=False)] + pinwheel(100, 100, 74))
    ps += [sparkle(168, 32, 14), sparkle(30, 160, 11)]
    return ps
