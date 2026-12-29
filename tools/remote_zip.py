#!/usr/bin/env python3
"""Minimal HTTP-Range zip reader: list entries and extract only the members we need.

OpenGameArt serves big packs (60-70 MB) at ~30 KB/s per connection, so instead of
downloading whole archives we read the central directory with Range requests and
pull just the animation PNGs for the characters used in the game.

Usage:
    python remote_zip.py list <url> [regex]
    python remote_zip.py extract <url> <out_dir> <regex> [--threads 12]
"""
import io
import os
import re
import struct
import sys
import time
import urllib.request
import zlib
from concurrent.futures import ThreadPoolExecutor

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"


def fetch(url, start=None, end=None, retries=5):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            if start is not None:
                req.add_header("Range", f"bytes={start}-{end}")
            with urllib.request.urlopen(req, timeout=45) as resp:
                data = resp.read()
            if start is not None:
                expected = end - start + 1
                if len(data) != expected and resp.status == 200:
                    data = data[start:end + 1]
                if len(data) == 0 and expected > 0:
                    raise IOError("empty range response")
            return data
        except Exception as exc:  # noqa: BLE001
            if attempt == retries - 1:
                raise
            time.sleep(1.5 * (attempt + 1))


def content_size(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Range": "bytes=0-0"})
    with urllib.request.urlopen(req, timeout=45) as resp:
        cr = resp.headers.get("Content-Range", "")
        if "/" in cr:
            return int(cr.rsplit("/", 1)[1])
        return int(resp.headers["Content-Length"])


def list_entries(url):
    size = content_size(url)
    tail_len = min(size, 131072)
    tail_start = size - tail_len
    tail = fetch(url, tail_start, size - 1)
    pos = tail.rfind(b"PK\x05\x06")
    if pos < 0:
        raise RuntimeError("EOCD not found")
    _, _, _, _, _, cd_size, cd_off, _ = struct.unpack_from("<4sHHHHIIH", tail, pos)
    if cd_off == 0xFFFFFFFF or cd_size == 0xFFFFFFFF:
        raise RuntimeError("zip64 archives are not supported")
    # cd may already be inside the fetched tail
    if cd_off >= tail_start:
        cd = tail[cd_off - tail_start: cd_off - tail_start + cd_size]
    else:
        cd = fetch(url, cd_off, cd_off + cd_size - 1)
    entries = []
    i = 0
    while i < len(cd) and cd[i:i + 4] == b"PK\x01\x02":
        method, _, _, _, csize, usize, nlen, elen, clen = struct.unpack_from("<HHHIIIHHH", cd, i + 10)
        lho = struct.unpack_from("<I", cd, i + 42)[0]
        name = cd[i + 46: i + 46 + nlen].decode("utf-8", "replace")
        entries.append({"name": name, "method": method, "csize": csize, "usize": usize, "offset": lho})
        i += 46 + nlen + elen + clen
    return entries


def extract_one(url, e):
    head = fetch(url, e["offset"], e["offset"] + 29)
    if head[:4] != b"PK\x03\x04":
        raise RuntimeError(f"bad local header for {e['name']}")
    nlen, elen = struct.unpack_from("<HH", head, 26)
    data_start = e["offset"] + 30 + nlen + elen
    raw = fetch(url, data_start, data_start + e["csize"] - 1)
    if e["method"] == 0:
        return raw
    if e["method"] == 8:
        return zlib.decompress(raw, -15)
    raise RuntimeError(f"unsupported method {e['method']} for {e['name']}")


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 1
    mode, url = sys.argv[1], sys.argv[2]
    entries = list_entries(url)
    if mode == "list":
        pat = re.compile(sys.argv[3], re.I) if len(sys.argv) > 3 else None
        print(f"{len(entries)} entries")
        for e in entries:
            if pat and not pat.search(e["name"]):
                continue
            print(f"  {e['usize']:>9}  {e['csize']:>9}  {e['name']}")
        return 0
    if mode == "extract":
        out_dir, pat = sys.argv[3], sys.argv[4]
        threads = 12
        if "--threads" in sys.argv:
            threads = int(sys.argv[sys.argv.index("--threads") + 1])
        rx = re.compile(pat, re.I)
        picks = [e for e in entries if rx.search(e["name"]) and not e["name"].endswith("/")]
        print(f"extracting {len(picks)} / {len(entries)} entries to {out_dir}")
        os.makedirs(out_dir, exist_ok=True)
        total = sum(e["csize"] for e in picks)
        done = [0]

        def work(e):
            data = extract_one(url, e)
            rel = e["name"].replace("\\", "/").lstrip("/")
            dest = os.path.join(out_dir, rel)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "wb") as fh:
                fh.write(data)
            done[0] += e["csize"]
            if done[0] % (2 * 1024 * 1024) < e["csize"] or done[0] == total:
                print(f"  {done[0] / 1048576:.1f}/{total / 1048576:.1f} MB", flush=True)
            return dest

        with ThreadPoolExecutor(max_workers=threads) as pool:
            list(pool.map(work, picks))
        print("done")
        return 0
    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(main())
