#!/usr/bin/env python3
"""Tiny Chrome DevTools Protocol driver (no third-party browser automation needed).

Used by the scenario checks in _tmp/run_test.py to drive the game headlessly:
navigate, evaluate JS, press keys, click, and capture screenshots + console errors.
"""
import base64
import json
import os
import subprocess
import time
import urllib.request

import websocket  # websocket-client

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

KEYDEF = {
    "A": ("KeyA", "a", 65), "D": ("KeyD", "d", 68), "W": ("KeyW", "w", 87), "S": ("KeyS", "s", 83),
    "J": ("KeyJ", "j", 74), "K": ("KeyK", "k", 75), "L": ("KeyL", "l", 76), "H": ("KeyH", "h", 72),
    "E": ("KeyE", "e", 69), "P": ("KeyP", "p", 80), "SPACE": ("Space", " ", 32),
    "ENTER": ("Enter", "Enter", 13), "ESC": ("Escape", "Escape", 27),
    "SHIFT": ("ShiftLeft", "Shift", 16), "UP": ("ArrowUp", "ArrowUp", 38), "DOWN": ("ArrowDown", "ArrowDown", 40),
    "LEFT": ("ArrowLeft", "ArrowLeft", 37), "RIGHT": ("ArrowRight", "ArrowRight", 39),
    "1": ("Digit1", "1", 49), "2": ("Digit2", "2", 50),
    "3": ("Digit3", "3", 51), "4": ("Digit4", "4", 52), "5": ("Digit5", "5", 53),
    "6": ("Digit6", "6", 54), "7": ("Digit7", "7", 55), "8": ("Digit8", "8", 56),
    "9": ("Digit9", "9", 57), "0": ("Digit0", "0", 48),
    "TAB": ("Tab", "Tab", 9), "B": ("KeyB", "b", 66), "Q": ("KeyQ", "q", 81), "R": ("KeyR", "r", 82),
}


class Chrome:
    def __init__(self, width=1280, height=720, port=9333, profile_dir=None):
        exe = next((p for p in CHROME_CANDIDATES if os.path.exists(p)), None)
        if not exe:
            raise SystemExit("no chrome/edge found")
        self.port = port
        self.width, self.height = width, height
        self.profile_dir = profile_dir or os.path.join(ROOT, "_tmp", "chrome-profile")
        os.makedirs(self.profile_dir, exist_ok=True)
        args = [exe, "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
                "--autoplay-policy=no-user-gesture-required", "--mute-audio",
                "--disable-extensions", "--disable-background-networking", "--disable-sync",
                "--no-first-run", "--no-default-browser-check",
                "--allow-file-access-from-files",
                f"--remote-debugging-port={port}", f"--user-data-dir={self.profile_dir}",
                f"--window-size={width},{height}", "about:blank"]
        self.proc = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        ws_url = None
        for _ in range(80):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=1) as r:
                    tabs = json.loads(r.read().decode("utf-8"))
                page = next(t for t in tabs if t.get("type") == "page")
                ws_url = page["webSocketDebuggerUrl"]
                break
            except Exception:
                time.sleep(0.25)
        if not ws_url:
            raise SystemExit("chrome did not start")
        self.ws = websocket.create_connection(ws_url, timeout=30, max_size=64 * 1024 * 1024)
        self.mid = 0
        self.events = []
        self.console = []
        self.call("Page.enable")
        self.call("Runtime.enable")
        self.call("Log.enable")
        self.call("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": False})

    def call(self, method, params=None):
        self.mid += 1
        mid = self.mid
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == mid:
                if "error" in msg:
                    raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get("result", {})
            self._handle(msg)

    def _handle(self, msg):
        m = msg.get("method")
        if m == "Runtime.consoleAPICalled":
            args = " ".join(str(a.get("value", a.get("description", ""))) for a in msg.get("params", {}).get("args", []))
            self.console.append(f"[{msg['params'].get('type')}] {args}")
        elif m == "Runtime.exceptionThrown":
            d = msg["params"].get("exceptionDetails", {})
            txt = d.get("exception", {}).get("description") or d.get("text")
            self.console.append(f"[EXCEPTION] {txt}")
        elif m == "Log.entryAdded":
            e = msg["params"].get("entry", {})
            if e.get("level") == "error":
                self.console.append(f"[{e.get('level')}] {e.get('text')} {e.get('url', '')}")
        self.events.append(msg)

    def pump(self, seconds):
        end = time.time() + seconds
        self.ws.settimeout(0.1)
        while time.time() < end:
            try:
                msg = json.loads(self.ws.recv())
                self._handle(msg)
            except Exception:
                pass
        self.ws.settimeout(30)

    def goto(self, path, wait=1.2):
        url = path if path.startswith("file:") or path.startswith("http") else "file:///" + os.path.join(ROOT, path).replace("\\", "/")
        self.call("Page.navigate", {"url": url})
        self.pump(wait)

    def js(self, expr, await_promise=False):
        r = self.call("Runtime.evaluate", {"expression": expr, "returnByValue": True, "awaitPromise": await_promise})
        if "exceptionDetails" in r:
            d = r["exceptionDetails"]
            raise RuntimeError("JS error: " + str(d.get("exception", {}).get("description") or d.get("text")))
        return r.get("result", {}).get("value")

    def key_down(self, name):
        code, key, vk = KEYDEF[name]
        self.call("Input.dispatchKeyEvent", {"type": "keyDown", "code": code, "key": key, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk})
        self.pump(0.04)

    def key_up(self, name):
        code, key, vk = KEYDEF[name]
        self.call("Input.dispatchKeyEvent", {"type": "keyUp", "code": code, "key": key, "windowsVirtualKeyCode": vk, "nativeVirtualKeyCode": vk})
        self.pump(0.04)

    def tap(self, name, hold=0.09, after=0.05):
        self.key_down(name)
        self.pump(hold)
        self.key_up(name)
        self.pump(after)

    def hold(self, name, seconds):
        self.key_down(name)
        self.pump(seconds)
        self.key_up(name)

    def click(self, x, y):
        for t in ("mousePressed", "mouseReleased"):
            self.call("Input.dispatchMouseEvent", {"type": t, "x": x, "y": y, "button": "left", "clickCount": 1})
            self.pump(0.06)

    def click_sel(self, selector):
        """Click the centre of an element (uses real mouse events so overlay CSS/layout is exercised)."""
        box = self.js("(function(){var e=document.querySelector(%s); if(!e) return null; var r=e.getBoundingClientRect(); return {x:r.left+r.width/2, y:r.top+r.height/2, w:r.width, h:r.height};})()" % json.dumps(selector))
        if not box:
            raise RuntimeError("selector not found: " + selector)
        self.click(box["x"], box["y"])
        return box

    def shot(self, name):
        os.makedirs(os.path.join(ROOT, "_tmp", "shots"), exist_ok=True)
        data = self.call("Page.captureScreenshot", {"format": "png"})["data"]
        path = os.path.join(ROOT, "_tmp", "shots", name + ".png")
        with open(path, "wb") as fh:
            fh.write(base64.b64decode(data))
        return path

    def close(self):
        try:
            self.ws.close()
        except Exception:
            pass
        try:
            self.call("Browser.close")
        except Exception:
            pass
        time.sleep(0.4)
        try:
            self.proc.kill()
        except Exception:
            pass
