#!/usr/bin/env python3
"""Build sprite atlases + atlas.json from the downloaded CC0 / CC-BY chibi frames.

Inputs (kept outside the repo, see CREDITS in README):
  _tmp/dl/chibi_knight.zip, chibi_goblin.zip, enemyguy.zip, free_rpg_sprites.zip
  _tmp/dl/x/{angel2,angel3,reaper2,reaper3,orc,ogre}/<Anim>/NN.png
Outputs:
  assets/sprites/<name>.png        one atlas per character (rows = animations)
  assets/atlas.json                metadata + base64 data URLs, consumed by tools/build.py
  _tmp/sheets/atlas_<name>.png     contact sheet for visual QA
"""
import base64
import io
import json
import os
import sys
import zipfile

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DL = os.path.join(ROOT, "_tmp", "dl")
OUT_PNG = os.path.join(ROOT, "assets", "sprites")
OUT_JSON = os.path.join(ROOT, "assets", "atlas.json")
QA_DIR = os.path.join(ROOT, "_tmp", "sheets")

ANIM_ORDER = ["idle", "run", "attack", "hurt", "die", "jump"]
ANIM_FPS = {"idle": 8, "run": 14, "attack": 20, "hurt": 12, "die": 9, "jump": 1}
PAD = 3

ZIP_CHARS = {
    "knight": {
        "zip": "chibi_knight.zip", "target_h": 100, "flip": True, "mode": "canvas", "prefix": "CHIBI KNIGHT-PNG",
        "dirs": {"idle": "01-Idle_", "run": "02-Run_", "attack": "03-Attack_", "hurt": "05-Hurt_", "die": "06-Die_", "jump": "04-Jump_"},
    },
    "goblin": {
        "zip": "chibi_goblin.zip", "target_h": 92, "flip": True, "mode": "canvas", "prefix": "2D CHIBI GOBLIN/CHIBI GOBLIN-PNG",
        "dirs": {"idle": "01-Idle_/01-NoBlink", "run": "02-Run_", "attack": "03-Attack_", "hurt": "05-Hurt_", "die": "06-Die_", "jump": "04-Jump_"},
    },
    "bandit": {
        "zip": "enemyguy.zip", "target_h": 100, "flip": False, "mode": "canvas", "prefix": "_02",
        "dirs": {"idle": "01-Idle", "run": "02-Walk", "attack": "03-Attack", "hurt": "07-Hurt", "die": "08-Die", "jump": "05-JumpUp"},
    },
    "slime": {
        "zip": "free_rpg_sprites.zip", "target_h": 54, "flip": False, "mode": "crop", "prefix": "Free RPG Sprites/PNG_/SLIME04",
        "dirs": {"idle": "01-Idle", "run": "02-Move", "attack": "03-Attack", "hurt": "04-Hurt", "die": "05-Dead", "jump": "02-Move"},
    },
    "wolf": {
        "zip": "wolf.zip", "target_h": 88, "flip": False, "mode": "crop", "prefix": "Wolf",
        "dirs": {"idle": "Idle", "run": "Run", "attack": "Attack", "hurt": "Hurt", "die": "Dead", "jump": "Run"},
        "limits": {"idle": 8, "run": 8, "attack": 8, "hurt": 4, "die": 8, "jump": 1},
    },
    "mushroom": {
        "zip": "mushroom.zip", "target_h": 84, "flip": False, "mode": "crop", "prefix": "Mushroom",
        "dirs": {"idle": "01_Idle", "run": "02_Walk", "attack": "03_Attack", "hurt": "04_Hurt", "die": "05_Dead", "jump": "02_Walk"},
        "limits": {"idle": 8, "run": 8, "attack": 8, "hurt": 4, "die": 8, "jump": 1},
    },
    "bat": {
        "zip": "bat.zip", "target_h": 62, "flip": False, "mode": "crop", "prefix": "_02",
        "dirs": {"idle": "01-Idle", "run": "02-Fly", "attack": "03-Attack", "hurt": "04-Hurt/NoFX", "die": "05-Die", "jump": "02-Fly"},
        "limits": {"idle": 8, "run": 8, "attack": 8, "hurt": 4, "die": 8, "jump": 1},
    },
}

FOLDER_CHARS = {
    "angel2": {"target_h": 100, "flip": False, "mode": "canvas"},
    "angel3": {"target_h": 138, "flip": False, "mode": "canvas"},   # final boss
    "reaper2": {"target_h": 96, "flip": False, "mode": "canvas"},
    "reaper3": {"target_h": 104, "flip": False, "mode": "canvas"},
    "orc": {"target_h": 100, "flip": False, "mode": "canvas"},
    "ogre": {"target_h": 116, "flip": False, "mode": "canvas"},
}
FOLDER_ANIMS = {"idle": "Idle", "run": "Running", "attack": "Attack", "hurt": "Hurt", "die": "Dying", "jump": "Jump Loop"}


def load_png(data):
    return Image.open(io.BytesIO(data)).convert("RGBA")


def zip_frames(zf, prefix, dirs, anim, limit=None):
    base = prefix + "/" + dirs[anim]
    names = sorted(
        n for n in zf.namelist()
        if n.startswith(base + "/") and n.lower().endswith(".png") and "/" not in n[len(base) + 1:]
    )
    if limit:
        names = names[:limit]
    return [load_png(zf.read(n)) for n in names]


def folder_frames(path, anim, limit=None):
    d = os.path.join(path, FOLDER_ANIMS[anim])
    fs = sorted(f for f in os.listdir(d) if f.lower().endswith(".png"))
    if limit:
        fs = fs[:limit]
    return [load_png(open(os.path.join(d, f), "rb").read()) for f in fs]


def build_frames(images, anim, flip):
    """returns dict anim -> list of RGBA frames (flipped if needed)"""
    out = []
    for im in images:
        if flip:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        out.append(im)
    return out


def alpha_bbox(im):
    return im.getchannel("A").getbbox() or (0, 0, im.width, im.height)


def build_char(name, cfg, get_images):
    frames = {a: build_frames(get_images(a), a, cfg["flip"]) for a in ANIM_ORDER}
    # jump falls back to run's first 2 frames if only 1 frame exists
    if len(frames["jump"]) == 1:
        frames["jump"] = frames["jump"]
    mode = cfg["mode"]
    target_h = cfg["target_h"]

    placements = []  # (anim, frame_image, sx_anchor, sy_anchor, scale) in source pixel space
    if mode == "canvas":
        base = frames["idle"][0]
        W, H = base.size
        ax, base_y = W / 2.0, alpha_bbox(base)[3]
        top = alpha_bbox(base)[1]
        scale = target_h / float(base_y - top)
        src_ax, src_ay = ax, base_y
        # keep every frame on the same canvas grid
        for a in ANIM_ORDER:
            for im in frames[a]:
                placements.append((a, im, src_ax, src_ay, scale, None))
    else:  # crop: align each frame's content bbox bottom-center; fixed scale from idle
        boxes = [alpha_bbox(im) for im in frames["idle"]]
        base_h = sum((b[3] - b[1]) for b in boxes) / len(boxes)
        scale = target_h / base_h
        for a in ANIM_ORDER:
            for im in frames[a]:
                b = alpha_bbox(im)
                cx, by = (b[0] + b[2]) / 2.0, b[3]
                placements.append((a, im, cx, by, scale, b))

    # measure needed extents relative to anchor (in dest pixels)
    min_x = min_y = 1e9
    max_x = max_y = -1e9
    for a, im, sx, sy, sc, box in placements:
        if box:
            l, t, r, b = box
        else:
            l, t, r, b = 0, 0, im.width, im.height
        min_x = min(min_x, (l - sx) * sc)
        max_x = max(max_x, (r - sx) * sc)
        min_y = min(min_y, (t - sy) * sc)
        max_y = max(max_y, (b - sy) * sc)

    ax_out = PAD + int(round(-min_x))
    ay_out = PAD + int(round(-min_y))
    fw = ax_out + int(round(max_x)) + PAD
    fh = ay_out + int(round(max_y)) + PAD

    rows = {}
    for a in ANIM_ORDER:
        rows[a] = [p for p in placements if p[0] == a]

    cols = max(len(v) for v in rows.values())
    atlas = Image.new("RGBA", (cols * fw, len(ANIM_ORDER) * fh), (0, 0, 0, 0))
    meta_anims = {}
    for r, a in enumerate(ANIM_ORDER):
        for c, (_, im, sx, sy, sc, box) in enumerate(rows[a]):
            if box:
                l, t, r2, b = box
                crop = im.crop((l, t, r2, b))
                w2 = max(1, int(round((r2 - l) * sc)))
                h2 = max(1, int(round((b - t) * sc)))
                crop = crop.resize((w2, h2), Image.LANCZOS)
                px = ax_out - w2 // 2
                py = ay_out - h2
            else:
                w2 = max(1, int(round(im.width * sc)))
                h2 = max(1, int(round(im.height * sc)))
                res = im.resize((w2, h2), Image.LANCZOS)
                px = ax_out - int(round(sx * sc))
                py = ay_out - int(round(sy * sc))
                crop = res
            # fw/fh were measured from all frames, so every cell fits by construction
            atlas.alpha_composite(crop, (c * fw + px, r * fh + py))
        meta_anims[a] = {"row": r, "n": len(rows[a]), "fps": ANIM_FPS[a]}

    return atlas, {"fw": fw, "fh": fh, "ax": ax_out, "ay": ay_out, "h": target_h, "anims": meta_anims}


def main():
    os.makedirs(OUT_PNG, exist_ok=True)
    os.makedirs(QA_DIR, exist_ok=True)
    only = sys.argv[1:] if len(sys.argv) > 1 else None
    atlas_meta_path = OUT_JSON if os.path.exists(OUT_JSON) else None
    result = {"sprites": {}}
    if atlas_meta_path and only:
        result = json.load(open(atlas_meta_path, encoding="utf-8"))
    wanted = only or (list(ZIP_CHARS) + list(FOLDER_CHARS))

    for name in wanted:
        if name in ZIP_CHARS:
            cfg = ZIP_CHARS[name]
            zf = zipfile.ZipFile(os.path.join(DL, cfg["zip"]))

            def get_images(anim, zf=zf, cfg=cfg):
                lim = cfg.get("limits", {}).get(anim)
                return zip_frames(zf, cfg["prefix"], cfg["dirs"], anim, lim)

            atlas, meta = build_char(name, cfg, get_images)
            src_note = cfg["zip"]
        else:
            cfg = FOLDER_CHARS[name]
            root = os.path.join(DL, "x", name)

            def get_images(anim, root=root):
                return folder_frames(root, anim)

            atlas, meta = build_char(name, cfg, get_images)
            src_note = f"remote pack -> {name}"

        atlas_path = os.path.join(OUT_PNG, name + ".png")
        # palette-quantise: 96 colours keeps the chibi shading crisp while shrinking each atlas ~5x
        atlas.quantize(colors=96, method=Image.FASTOCTREE, dither=Image.NONE).save(atlas_path, optimize=True)
        raw = open(atlas_path, "rb").read()
        meta["img"] = "data:image/png;base64," + base64.b64encode(raw).decode("ascii")
        meta["w"], meta["hpx"] = atlas.size
        # jackson-free simple summary
        print(f"{name:8s} fw={meta['fw']:3d} fh={meta['fh']:3d} ax={meta['ax']:3d} ay={meta['ay']:3d} atlas={atlas.size} png={len(raw)//1024}KB  ({src_note})")
        result["sprites"][name] = meta

        # QA contact sheet: idle[0], run[2], attack[2], attack[5], hurt[1], die[-1]
        picks = [("idle", 0), ("run", 2), ("attack", 2), ("attack", 5), ("attack", 8), ("hurt", 1), ("die", meta["anims"]["die"]["n"] - 1)]
        qa = Image.new("RGBA", (len(picks) * meta["fw"], meta["fh"]), (70, 110, 130, 255))
        for i, (a, idx) in enumerate(picks):
            idx = min(idx, meta["anims"][a]["n"] - 1)
            col = idx
            row = meta["anims"][a]["row"]
            cell = atlas.crop((col * meta["fw"], row * meta["fh"], (col + 1) * meta["fw"], (row + 1) * meta["fh"]))
            qa.alpha_composite(cell, (i * meta["fw"], 0))
        qa.convert("RGB").save(os.path.join(QA_DIR, f"atlas_{name}.png"))

    with open(OUT_JSON, "w", encoding="utf-8") as fh:
        json.dump(result, fh)
    total = sum(len(v["img"]) for v in result["sprites"].values()) / 1048576
    print(f"atlas.json written: {len(result['sprites'])} sprites, {total:.2f} MB of base64")


if __name__ == "__main__":
    main()
