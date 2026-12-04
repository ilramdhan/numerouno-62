"""ui/icons_sprite.svg - system icons as <symbol>s, 24 px grid, 2 px stroke, round caps/joins.

Base set: Lucide (ISC), fetched with `npm pack lucide-static` into a temp dir on each run.
Two glyphs are composed from Lucide parts (reduced-motion = activity + slash, colour-blind =
contrast). Usage: <svg><use href="icons_sprite.svg#i-settings"/></svg>, colour via `color`/currentColor.
Run: .venv/bin/python -I scripts/ui_icons.py
"""
import re
import subprocess
import sys
import tempfile
import tarfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from brandlib import ROOT, upsert_section  # noqa: E402

OUT = ROOT / "ui" / "icons_sprite.svg"

#: our id -> lucide file (None = composed below)
ICONS = {
    "settings": "settings", "sound-on": "volume-2", "sound-off": "volume-x", "music": "music",
    "copy": "copy", "share": "share-2", "friends": "users", "invite": "user-plus", "emote": "smile",
    "chat": "message-circle", "back": "arrow-left", "close": "x", "info": "info", "help": "circle-help",
    "pause": "pause", "play": "play", "timer": "timer", "crown": "crown", "trophy": "trophy", "bot": "bot",
    "wifi-off": "wifi-off", "language": "languages", "colour-blind": "contrast",
    "reduced-motion": None, "check": "check", "plus": "plus", "minus": "minus", "menu": "menu",
    "lock": "lock", "user": "user", "home": "house", "refresh": "refresh-cw", "fullscreen": "maximize",
    "leave": "log-out", "star": "star", "bell": "bell", "eye": "eye", "edit": "pencil", "search": "search",
    "link": "link",
}


def fetch() -> tuple[Path, str]:
    tmp = Path(tempfile.mkdtemp(prefix="lucide_"))
    subprocess.run(["npm", "pack", "lucide-static", "--silent"], cwd=tmp, check=True, capture_output=True)
    tgz = next(tmp.glob("lucide-static-*.tgz"))
    ver = re.search(r"lucide-static-(.+)\.tgz", tgz.name).group(1)
    with tarfile.open(tgz) as t:
        t.extractall(tmp / "x", filter="data")
    return tmp / "x" / "package" / "icons", ver


def inner(svg: str) -> str:
    body = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    body = re.sub(r"\s+", " ", body).strip()
    return re.sub(r"\s*/>", "/>", body).replace(" />", "/>")


def main():
    src, ver = fetch()
    syms, sizes = [], {}
    for name, lu in ICONS.items():
        if lu:
            body = inner((src / f"{lu}.svg").read_text())
        else:  # reduced-motion: activity line struck through
            body = inner((src / "activity.svg").read_text()) + '<path d="M3 3l18 18"/>'
        syms.append(f'<symbol id="i-{name}" viewBox="0 0 24 24"><title>{name}</title>'
                    f'<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{body}</g></symbol>')
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" style="display:none">'
           + "".join(syms) + "</svg>\n")
    OUT.write_text(svg)
    upsert_section(ROOT / "LICENSES.md", "ui:licenses",
                   f"## UI icons (retrieved 2026-12-04)\n\n| Source | Licence | Files |\n|---|---|---|\n"
                   f"| Lucide `lucide-static` {ver} (https://github.com/lucide-icons/lucide, npm `lucide-static`) | ISC "
                   f"(Feather-derived icons: MIT) | `ui/icons_sprite.svg` ({len(ICONS)} symbols, geometry unmodified; "
                   f"`reduced-motion` = Lucide `activity` + one added slash) |\n")
    print(len(ICONS), "icons", OUT.stat().st_size, "bytes", "lucide", ver)


if __name__ == "__main__":
    main()


def preview():
    """preview/ui_icons.png: all icons at 24 and 48 px on paper and on ink."""
    from PIL import Image, ImageDraw, ImageFont
    from brandlib import FONTS, PREVIEW, load_palette, render_svg
    P = load_palette()["neutrals"]
    sprite = OUT.read_text().replace(' style="display:none"', "")
    names = list(ICONS)
    cols, cell = 10, 96
    rows = -(-len(names) // cols)
    W = cols * cell * 2 + 60
    H = rows * cell + 106

    def sheet(bg, fg, size, x0):
        o = [f'<rect x="{x0}" y="60" width="{cols * cell}" height="{rows * cell}" rx="18" fill="{bg}"/>']
        for i, n in enumerate(names):
            x = x0 + (i % cols) * cell + (cell - size) / 2
            y = 60 + (i // cols) * cell + (cell - size) / 2
            o.append(f'<use href="#i-{n}" x="{x}" y="{y}" width="{size}" height="{size}" style="color:{fg}"/>')
        return "".join(o)

    body = (f'<rect width="{W}" height="{H + rows * cell + 40}" fill="{P["paper"]}"/>' + sheet(P["paper"], P["ink"], 24, 20)
            + sheet(P["ink"], P["paper"], 24, 40 + cols * cell))
    # second block: 48 px
    body2 = ""
    H2 = H + rows * cell + 60
    def sheet2(bg, fg, size, x0, y0):
        o = [f'<rect x="{x0}" y="{y0}" width="{cols * cell}" height="{rows * cell}" rx="18" fill="{bg}"/>']
        for i, n in enumerate(names):
            x = x0 + (i % cols) * cell + (cell - size) / 2
            y = y0 + (i // cols) * cell + (cell - size) / 2
            o.append(f'<use href="#i-{n}" x="{x}" y="{y}" width="{size}" height="{size}" style="color:{fg}"/>')
        return "".join(o)
    body2 = sheet2(P["paper"], P["ink"], 48, 20, H) + sheet2(P["ink"], P["paper"], 48, 40 + cols * cell, H)
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H2}" viewBox="0 0 {W} {H2}">'
           + sprite.split(">", 1)[1].rsplit("</svg>", 1)[0] + body + body2 + "</svg>")
    tmp = PREVIEW / "_ui_icons.svg"
    tmp.write_text(svg)
    render_svg(tmp, PREVIEW / "ui_icons.png")
    tmp.unlink()
    im = Image.open(PREVIEW / "ui_icons.png").convert("RGB")
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(str(FONTS["jakarta600"]), 20)
    d.text((20, 20), "icons_sprite.svg  24 px on paper / on ink", font=f, fill=P["ink"])
    d.text((20, H - 36), "48 px", font=f, fill=P["ink"])
    im.save(PREVIEW / "ui_icons.png")


if __name__ == "__main__":
    preview()
