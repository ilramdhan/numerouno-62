"""Write every card master SVG: icons, stamps, the 97 faces. Then rasterise the face cache.

Run: .venv/bin/python -I scripts/cards_build.py
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cardlib as cl  # noqa: E402
from brandlib import render_svg, svg_wrap  # noqa: E402

SRC = cl.CARDS / "src"


def write_icons():
    out = SRC / "icons"
    out.mkdir(parents=True, exist_ok=True)
    col = cl.colours(cl.FIELD["blue"])
    for name, fn in cl.ICONS.items():
        body = cl.render(fn(), col, 4.0)          # 4 units in the 100 box = 2 px at 48 px
        (out / f"{name}.svg").write_text(svg_wrap(body, 96, 96, vb="-7 -7 114 114"))
    return len(cl.ICONS)


def write_stamps():
    out = SRC / "stamps"
    out.mkdir(parents=True, exist_ok=True)
    for v in cl.STAMP:
        defs, body = cl.stamp(v, 110, 110, 1.0, "st")
        (out / f"stamp_{v}.svg").write_text(svg_wrap(f"<defs>{defs}</defs>{body}", 220, 220))


def write_faces():
    out = SRC / "faces"
    out.mkdir(parents=True, exist_ok=True)
    keys = [c["key"] for c in cl.all_cards()]
    for k in keys:
        svg = cl.face_svg(k)
        assert "<text" not in svg
        cl.face_path(k).write_text(svg)
    stale = {p.stem for p in out.glob("*.svg")} - set(keys)
    for s in stale:
        (out / f"{s}.svg").unlink()
    return keys


def main():
    n = write_icons()
    write_stamps()
    keys = write_faces()
    cl.CACHE.mkdir(parents=True, exist_ok=True)

    def rast(k):
        for w in (312, 624):
            render_svg(cl.face_path(k), cl.CACHE / f"{k}@{w}.png", width=w)
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(rast, keys))
    sizes = [cl.face_path(k).stat().st_size for k in keys]
    print(f"icons {n}, stamps {len(cl.STAMP)}, faces {len(keys)}, face svg bytes max {max(sizes)} total {sum(sizes)}")


if __name__ == "__main__":
    main()
