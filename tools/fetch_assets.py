#!/usr/bin/env python3
"""Fetch only the animation PNGs needed from Segel's big chibi packs on OpenGameArt.

The full archives are 55-70 MB each (they bundle PSD/vector sources we do not need),
so we use remote_zip's Range access and pull just the frame subsets below.

Run:  python tools/fetch_assets.py <out_dir>
Layout produced: <out_dir>/<char>/<Anim>/<file>.png
"""
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from remote_zip import list_entries, extract_one  # noqa: E402

BASE = "https://opengameart.org/sites/default/files/"
PACKS = {
    "fallen": BASE + "fallen-angel-chibi-2d-game-sprites-png.zip",
    "reaper": BASE + "Reaper_Man.zip",
    "orc": BASE + "orc-ogre-and-goblin-chibi-2d-game-sprites-png.zip",
}

# frame subsets: idle 8, run 8, attack 12, hurt 4, die 8, jump 1  => 41 frames per character
SUBSET = {
    "Idle": r"(00[02468]|01[024])",
    "Running": r"(00\d|01[01])",
    "Slashing": r"(00\d|01[01])",
    "Throwing": r"(00\d|01[01])",
    "Hurt": r"00[0-3]",
    "Dying": r"(00[0-3]|005|007|009|012)",
    "Jump Loop": r"000",
}

# (out_name, pack, folder prefix, source anim name -> normalised anim key)
CHARS = [
    ("angel2", "fallen", "Fallen_Angels_2", "Fallen_Angels", {"Idle": "Idle", "Running": "Running", "Attack": "Throwing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
    ("angel3", "fallen", "Fallen_Angels_3", "Fallen_Angels", {"Idle": "Idle", "Running": "Running", "Attack": "Slashing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
    ("reaper2", "reaper", "Reaper_Man_2", "Reaper_Man", {"Idle": "Idle", "Running": "Running", "Attack": "Throwing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
    ("reaper3", "reaper", "Reaper_Man_3", "Reaper_Man", {"Idle": "Idle", "Running": "Running", "Attack": "Throwing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
    ("orc", "orc", "Orc", "Orc", {"Idle": "Idle", "Running": "Running", "Attack": "Slashing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
    ("ogre", "orc", "Ogre", "Ogre", {"Idle": "Idle", "Running": "Running", "Attack": "Slashing", "Hurt": "Hurt", "Dying": "Dying", "Jump Loop": "Jump Loop"}),
]


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "assets/raw"
    listings = {}
    for pack, url in PACKS.items():
        print("listing", pack, flush=True)
        listings[pack] = list_entries(url)

    jobs = []
    for out_name, pack, folder, src, anims in CHARS:
        for out_anim, src_anim in anims.items():
            sub = SUBSET[src_anim]
            pat = re.compile(
                rf"^{re.escape(folder)}/PNG/PNG Sequences/{re.escape(src_anim)}/"
                rf"0_{re.escape(src)}_{re.escape(src_anim)}_{sub}\.png$"
            )
            picks = [e for e in listings[pack] if pat.match(e["name"])]
            if not picks:
                print("  !! no entries for", out_name, out_anim, flush=True)
                continue
            for idx, e in enumerate(sorted(picks, key=lambda x: x["name"])):
                jobs.append((out_name, out_anim, idx, PACKS[pack], e))

    print(f"{len(jobs)} frames to fetch", flush=True)
    total = sum(j[4]["csize"] for j in jobs)
    done = [0]

    def work(job):
        out_name, out_anim, idx, url, e = job
        data = extract_one(url, e)
        d = os.path.join(out_dir, out_name, out_anim)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, f"{idx:02d}.png"), "wb") as fh:
            fh.write(data)
        done[0] += 1
        if done[0] % 20 == 0 or done[0] == len(jobs):
            print(f"  {done[0]}/{len(jobs)} frames", flush=True)

    with ThreadPoolExecutor(max_workers=16) as pool:
        list(pool.map(work, jobs))
    print(f"all done: {total / 1048576:.1f} MB")


if __name__ == "__main__":
    main()
