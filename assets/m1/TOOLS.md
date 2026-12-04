# Tools (checked 2026-12-04)
- Python 3.12 venv: `assets/m1/.venv/bin/python` — Pillow, numpy, fonttools, brotli, scikit-image, cairosvg (SVG→PNG works now).
- Node 22 + npx (use `npx --yes @gltf-transform/cli ...`). uv available for extra Python packages (`uv pip install --python .venv/bin/python X`).
- resvg 0.50 installed: `/opt/homebrew/bin/resvg`.
- Blender 5.3.0 installed: `/opt/homebrew/bin/blender` (headless: `blender -b -P script.py`). Its Python API is newer than most training data: probe with `blender -b --python-expr` and `dir()`/`bpy.ops` introspection before relying on remembered operator or node names.
- KTX2: `basisu` is installed (`/opt/homebrew/bin/basisu`); use `basisu -ktx2 -uastc -mipmap in.png` (UASTC) or `basisu -ktx2 -mipmap in.png` (ETC1S). toktx itself is not installed.
- Shell note: plain `ls` is shadowed in this shell; use `/bin/ls`.
