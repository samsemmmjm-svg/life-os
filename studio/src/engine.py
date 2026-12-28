"""
DEEP SIGNAL — deterministic motion-graphics engine for Arabic explainer films.

The film is data (scene.json); every frame is a pure function of t, so frame 214
is the same pixels on every render. Rules baked in (see skills/video-pack):
entrances 0.6 s expo-out, exits 0.3 s, 5% safe area, <= 3 flashes/s, >= 4.5:1
text contrast, <= 2 fonts per film.
"""
from __future__ import annotations
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import arabic_reshaper
from bidi.algorithm import get_display
import modules

W, H = 1920, 1080
SAFE_X, SAFE_Y = int(W * 0.05), int(H * 0.05)

# ─────────────────────────── palette ───────────────────────────
BG0 = (6, 8, 11)
BG1 = (9, 18, 26)
INK = (236, 244, 250)
DIM = (126, 150, 170)
AMBER = (255, 122, 47)
CYAN = (127, 227, 255)
RULE = (58, 78, 96)


def ease_out_expo(p: float) -> float:
    p = max(0.0, min(1.0, p))
    return 1.0 if p >= 1 else 1 - 2 ** (-10 * p)


def ease_in_out(p: float) -> float:
    p = max(0.0, min(1.0, p))
    return p * p * (3 - 2 * p)


def spring(p: float, k: float = 9.5) -> float:
    p = max(0.0, min(1.0, p))
    return 1 - math.exp(-k * p) * math.cos(p * 7.2)


_shape_cache: dict[str, str] = {}


# Cairo and Almarai ship no isolated-alef presentation form (U+FE8D); the base
# letter U+0627 is the identical shape, so we swap it instead of printing tofu.
_COMPAT = {"\ufe8d": "\u0627", "\ufefd": "\u0644\u0627", "\ufefe": "\u0644\u0627",
           "\ufe73": "", "\ufe75": ""}


def ar(text: str) -> str:
    if text not in _shape_cache:
        shaped = get_display(arabic_reshaper.reshape(text))
        for bad, good in _COMPAT.items():
            shaped = shaped.replace(bad, good)
        _shape_cache[text] = shaped
    return _shape_cache[text]


import unicodedata
_cmaps: dict[str, dict] = {}
_from_fonts = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "fonts")


def ar_for(text: str, font_name: str = "Lalezar-Regular") -> str:
    """Shape for a specific font. Lalezar/Baloo ship without several final/medial
    presentation forms, so any missing glyph falls back to its base letter
    (same shape, just unjoined) instead of printing a tofu box."""
    global _cmaps
    if font_name not in _cmaps:
        from fontTools.ttLib import TTFont
        path = os.path.join(_from_fonts, f"{font_name}.ttf")
        _cmaps[font_name] = TTFont(path).getBestCmap()
    cm = _cmaps[font_name]
    out = []
    for ch in ar(text):
        if ch.isspace() or ord(ch) in cm:
            out.append(ch)
            continue
        dec = unicodedata.decomposition(ch)
        base = None
        if dec and ">" in dec:
            part = dec.split()[-1]
            try:
                base = int(part, 16)
            except ValueError:
                base = None
        out.append(chr(base) if base and base in cm else ch)
    return "".join(out)


class Studio:
    def __init__(self, scene: dict, fonts_dir: str = "fonts", chrome: bool = True):
        self.chrome = chrome
        self.scene = scene
        self.meta = scene.get("meta", {})
        self.theme = scene.get("theme", {})
        self.fonts_dir = fonts_dir
        self.shots = scene["shots"]
        self._fonts: dict = {}
        self._layout()
        self._bg = self._build_background()
        self._grain = [self._build_grain(seed) for seed in range(4)]

    # ───────────────────────── timing ─────────────────────────
    def _layout(self):
        t = 0.0
        for s in self.shots:
            s["start"] = t
            t += s["dur"]
            s["end"] = t
        self.total = t

    def shot_at(self, t: float):
        for s in self.shots:
            if s["start"] <= t < s["end"]:
                return s, t - s["start"]
        return self.shots[-1], self.shots[-1]["dur"] - 1e-6

    # ───────────────────────── assets ─────────────────────────
    def font(self, name: str, size: int, wght: int | None = None):
        key = (name, size, wght)
        if key not in self._fonts:
            path = os.path.join(self.fonts_dir, f"{name}.ttf")
            f = ImageFont.truetype(path, size)
            if wght is not None:
                try:
                    axes = f.get_variation_axes()
                    f.set_variation_by_axes([wght] + [ax["default"] for ax in axes[1:]])
                except Exception:
                    pass
            self._fonts[key] = f
        return self._fonts[key]

    def _build_background(self):
        # vertical gradient + horizon glow
        top = np.array(BG0, dtype=np.float32)
        bot = np.array(BG1, dtype=np.float32)
        ramp = np.linspace(0, 1, H, dtype=np.float32)[:, None] ** 1.35
        col = top[None, :] * (1 - ramp) + bot[None, :] * ramp
        arr = np.repeat(col[:, None, :], W, axis=1)

        # horizon glow behind the type block
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        cx, cy = W * 0.66, H * 0.46
        d = np.sqrt(((xx - cx) / (W * 0.55)) ** 2 + ((yy - cy) / (H * 0.62)) ** 2)
        glow = np.clip(1 - d, 0, 1) ** 3
        arr += glow[..., None] * np.array([14, 26, 34], dtype=np.float32)

        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
        d = ImageDraw.Draw(img, "RGBA")
        # technical grid
        for x in range(0, W, 120):
            d.line([(x, 0), (x, H)], fill=(255, 255, 255, 5))
        for y in range(0, H, 120):
            d.line([(0, y), (W, y)], fill=(255, 255, 255, 3))
        # corner ticks (broadcast-package feel)
        m = SAFE_X
        for (x, y, dx, dy) in [(m, m, 1, 1), (W - m, m, -1, 1), (m, H - m, 1, -1), (W - m, H - m, -1, -1)]:
            d.line([(x, y), (x + 34 * dx, y)], fill=(127, 227, 255, 55), width=2)
            d.line([(x, y), (x, y + 34 * dy)], fill=(127, 227, 255, 55), width=2)
        # vignette
        v = Image.new("L", (W, H), 0)
        vd = ImageDraw.Draw(v)
        vd.ellipse([-W * 0.25, -H * 0.35, W * 1.25, H * 1.35], fill=255)
        v = v.filter(ImageFilter.GaussianBlur(220))
        black = Image.new("RGB", (W, H), (0, 0, 0))
        img = Image.composite(img, black, v.point(lambda p: 120 + int(p * 0.53)))
        return img

    def _build_grain(self, seed: int):
        rng = np.random.default_rng(seed)
        n = rng.normal(0, 1, (H // 2, W // 2)).astype(np.float32)
        g = Image.fromarray(np.clip(128 + n * 12, 0, 255).astype(np.uint8), "L").resize((W, H), Image.BILINEAR)
        return Image.merge("RGB", (g, g, g))

    # ───────────────────────── primitives ─────────────────────────
    def text(self, draw, xy, text, font, fill, anchor="ra", alpha=1.0):
        if alpha <= 0.01:
            return
        if alpha < 0.995:
            fill = tuple(int(c * alpha + 0 * (1 - alpha)) for c in fill[:3]) + (int(255 * alpha),)
            draw.text(xy, ar(text), font=font, fill=fill, anchor=anchor)
        else:
            draw.text(xy, ar(text), font=font, fill=fill, anchor=anchor)

    def words_line(self, draw, right_x, y, text, font, fill, reveal, alpha=1.0):
        """RTL per-word layout with a staggered rise."""
        words = text.split()
        widths = [font.getlength(ar(w)) for w in words]
        space = max(font.getlength(" "), font.size * 0.30)
        x = right_x
        for i, (w, wd) in enumerate(zip(words, widths)):
            p = max(0.0, min(1.0, (reveal - i * 0.055) / 0.34))
            if p > 0:
                e = ease_out_expo(p)
                off = (1 - e) * 30
                a = alpha * e
                self.text(draw, (x, y + off), w, font, fill, anchor="ra", alpha=a)
            x -= wd + space

    # ───────────────────────── frame ─────────────────────────
    def render(self, t: float) -> Image.Image:
        shot, lt = self.shot_at(t)
        frame = self._bg.copy()
        draw = ImageDraw.Draw(frame, "RGBA")
        ease = shot.get("ease", "cut")

        # global dip at shot edges
        edge = 1.0
        if ease == "dip":
            edge = min(1.0, min(lt, shot["dur"] - lt) / 0.28)

        if self.chrome:
            self._draw_head(draw, t)
            self._draw_scale(draw, shot)
        vis = shot.get("vis")
        if vis in ("ladder", "compare", "grid", "index"):
            modules.draw(self, draw, shot, lt)
        else:
            self._draw_clock(draw, shot, lt)
            self._draw_title(draw, shot, lt)
        if self.chrome:
            self._draw_timeline(draw, shot, lt)
            self._draw_footer(draw, t)

        # grain
        frame = Image.blend(frame, self._grain[int(t * 24) % len(self._grain)], 0.035)
        if edge < 0.999:
            frame = Image.blend(frame, Image.new("RGB", (W, H), BG0), 1 - edge)
        return frame

    def _draw_head(self, draw, t):
        f = self.font("NotoKufi", 26, 600)
        self.text(draw, (SAFE_X + 96, SAFE_Y + 6), "DEEP SIGNAL", f, (150, 178, 198), anchor="la")
        self.text(draw, (SAFE_X + 96, SAFE_Y + 42), "سلسلة · الحلقة ٠١", self.font("NotoKufi", 22, 500), (86, 108, 126), anchor="la")
        # record dot
        pulse = 0.5 + 0.5 * math.sin(t * 6.0)
        draw.ellipse([SAFE_X + 52, SAFE_Y + 12, SAFE_X + 68, SAFE_Y + 28],
                     fill=(255, 122, 47, int(140 + 90 * pulse)))
        draw.ellipse([SAFE_X + 60, SAFE_Y + 42, SAFE_X + 70, SAFE_Y + 52], fill=(80, 100, 118, 255))
        # running head
        draw.line([(SAFE_X + 52, SAFE_Y + 78), (SAFE_X + 52 + 520, SAFE_Y + 78)], fill=(38, 52, 66, 255), width=1)
        self.text(draw, (SAFE_X + 96, SAFE_Y + 92), self.meta.get("title", ""), self.font("NotoKufi", 24, 500), (92, 116, 134), anchor="la")

    def _draw_scale(self, draw, shot):
        """The story's own clock: one tick per beat, current one lit."""
        x = SAFE_X + 22
        y0, y1 = 262, 820
        idx = self.shots.index(shot)
        n = len(self.shots)
        if n < 2:
            return
        draw.line([(x, y0), (x, y1)], fill=(48, 66, 84, 255), width=2)
        fy = self.font("NotoKufi", 20, 600)
        for i, s in enumerate(self.shots):
            y = y0 + (y1 - y0) * (i / (n - 1))
            active = i == idx
            done = i < idx
            col = (255, 122, 47) if active else (127, 227, 255) if done else (70, 92, 112)
            w = 24 if active else 14
            draw.line([(x - w, y), (x + w, y)], fill=col + (255,), width=3 if active else 2)
            if active:
                draw.ellipse([x - 7, y - 7, x + 7, y + 7], fill=col + (255,))
                pass
            elif done:
                pass

    def _draw_clock(self, draw, shot, lt):
        clock = shot.get("clock", "")
        if not clock:
            return
        pop = spring(min(1.0, lt / 0.55))
        size = int(shot.get("clock_size", 150) * (0.94 + 0.06 * pop))
        f = self.font("NotoKufi", size, 860)
        top = 560
        self.text(draw, (SAFE_X + 96, top), clock, f, INK, anchor="la", alpha=min(1, lt / 0.22))
        lab = shot.get("clock_label", "مضى منذ الانقطاع")
        if lab:
            fl = self.font("NotoKufi", 26, 500)
            self.text(draw, (SAFE_X + 100, top + size + 42), lab, fl, (110, 136, 156), anchor="la")
        ch = shot.get("chapter", "")
        if ch:
            a = ease_out_expo(max(0, (lt - 0.12) / 0.5))
            fc = self.font("NotoKufi", 32, 700)
            w = draw.textlength(ar(ch), font=fc)
            y = top + size + 132
            draw.rectangle([SAFE_X + 96, y - 10, SAFE_X + 96 + w + 40, y + 48], fill=(255, 122, 47, int(240 * a)))
            self.text(draw, (SAFE_X + 96 + w + 22, y), ch, fc, (10, 14, 18), anchor="ra", alpha=a)

    def _draw_title(self, draw, shot, lt):
        right = W - SAFE_X
        y = H * 0.40
        kicker = shot.get("kicker")
        if kicker:
            fk = self.font("NotoKufi", 30, 700)
            a = ease_out_expo(max(0, (lt - 0.05) / 0.5))
            self.text(draw, (right, y - 66), kicker, fk, CYAN, alpha=a)
            rw = int(240 * ease_out_expo(max(0, (lt - 0.1) / 0.55)))
            draw.rectangle([right - rw, y - 26, right, y - 24], fill=(255, 122, 47, 210))

        lines = shot.get("title", [])
        ft = self.font("NotoKufi", shot.get("size", 98), 800)
        lead = shot.get("lead", 150)
        for i, line in enumerate(lines):
            local = lt - 0.18 - i * 0.12
            self.words_line(draw, right, y + i * lead, line, ft, INK, reveal=max(0.0, local * 3.2))

        note = shot.get("note")
        if note:
            fn = self.font("Amiri-Regular", 44)
            a = ease_out_expo(max(0, (lt - 0.5) / 0.6))
            # ink height, not the nominal size: NotoKufi's glyphs hang ~0.45x below
            # the anchor, which is how a note ended up printed through a headline
            bottom = y + (len(lines) - 1) * lead + ft.getbbox("أبجد")[3]
            self.text(draw, (right, bottom + 26), note, fn, (150, 174, 196), alpha=a)

    def _draw_timeline(self, draw, shot, lt):
        """Episode spine: one segment per shot, RTL, filling as the film runs."""
        n = len(self.shots)
        y = H - SAFE_Y - 46
        full = W - SAFE_X * 2
        seg = full / n
        gap = 10
        idx = self.shots.index(shot)
        prog = min(1.0, max(0.0, (shot["start"] + lt) / self.total))
        for i in range(n):
            x1 = W - SAFE_X - i * seg
            x0 = x1 - seg + gap
            done = i < idx
            active = i == idx
            if active:
                fillw = (x1 - x0) * min(1, lt / max(0.35, shot["dur"] * 0.85))
                draw.rectangle([x1 - fillw, y, x1, y + 5], fill=(255, 122, 47, 255))
                draw.rectangle([x0, y, x1 - fillw, y + 5], fill=(58, 78, 96, 255))
            elif done:
                draw.rectangle([x0, y, x1, y + 5], fill=(127, 227, 255, 150))
            else:
                draw.rectangle([x0, y, x1, y + 5], fill=(58, 78, 96, 190))
        # counter readout
        f = self.font("NotoKufi", 22, 600)
        self.text(draw, (SAFE_X, y - 36), f"{int(prog*100):02d}%", f, DIM, anchor="la")

    def _draw_footer(self, draw, t):
        f = self.font("NotoKufi", 22, 600)
        self.text(draw, (W - SAFE_X, H - SAFE_Y + 6), "١٩٢٠ · ٣٠ إطار", f, (58, 78, 96), anchor="ra")


def load_scene(path: str) -> dict:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)
