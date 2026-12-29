#!/usr/bin/env python3
"""Assemble the single-file game: src/shell.html + src/game.js + assets/atlas.json -> index.html"""
import json
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SHELL = os.path.join(ROOT, "src", "shell.html")
GAME_JS = os.path.join(ROOT, "src", "game.js")
ATLAS = os.path.join(ROOT, "assets", "atlas.json")
INDEX = os.path.join(ROOT, "index.html")
DEV = os.path.join(ROOT, "_tmp", "dev.html")


def build(out_path, atlas_json):
    html = open(SHELL, encoding="utf-8").read()
    js = open(GAME_JS, encoding="utf-8").read()
    if "/*__ATLAS__*/null" not in html:
        raise SystemExit("atlas marker missing in shell.html")
    if "/*__GAME_JS__*/" not in html:
        raise SystemExit("game js marker missing in shell.html")
    html = html.replace("/*__ATLAS__*/null", atlas_json, 1)
    html = html.replace("/*__GAME_JS__*/", js, 1)
    with open(out_path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(html)
    return len(html.encode("utf-8"))


def main():
    atlas = open(ATLAS, encoding="utf-8").read().strip()
    json.loads(atlas)  # sanity: must be valid JSON
    size = build(INDEX, atlas)
    print(f"built {INDEX}  ({size / 1024:.0f} KB)")
    if os.environ.get("AK_DEV") == "1":
        # dev build: atlas metadata with data URLs stripped out (layout/debug only)
        dev_atlas = re.sub(r'"img":\s*"[^"]*"', '"img": ""', atlas)
        dsize = build(DEV, dev_atlas)
        print(f"built {DEV} (dev, no atlas images)  ({dsize / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
