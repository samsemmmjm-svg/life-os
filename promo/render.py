#!/usr/bin/env python3
"""
مولّد عرض «مسار» — كل إطار يُرسم برمجيًا من هوية التطبيق نفسها.

    pip install --user --break-system-packages pillow fonttools brotli imageio-ffmpeg uharfbuzz freetype-py
    python3 promo/render.py            # الفيديو + الملصق + صورة المشاركة
    python3 promo/render.py --stills   # إطارات مختارة للمراجعة

لا متصفح ولا تسجيل شاشة: الشعار من `src/logo.tsx`، والألوان والأرقام من
`src/styles.css` و`src/i18n/ar.ts`. التشكيل العربي عبر HarfBuzz + FreeType
لأن Pillow هنا مبني بلا Raqm.
"""
from __future__ import annotations

import argparse
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import freetype
import uharfbuzz as hb
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
FONTS = REPO / 'node_modules/@fontsource-variable/cairo/files'
WORK = Path(tempfile.gettempdir()) / 'masar-promo'

# ── الهوية: نفس قيم styles.css ─────────────────────────────────────────────
W, H = 1080, 1920
BG = (16, 24, 38)
SURFACE = (21, 33, 49)
RAISED = (28, 43, 63)
ACCENT = (129, 229, 212)
ACCENT_SOFT = (32, 60, 67)
RULE = (52, 69, 92)
MUTED = (170, 187, 208)
TEXT = (236, 242, 251)
FPS = 30
BEATS = [(0.0, 4.0), (4.0, 8.2), (8.2, 13.4), (13.4, 18.6), (18.6, 22.6), (22.6, 27.0)]
DURATION = BEATS[-1][1]
# مدة «التصميم» لكل مشهد: الحركة تنتهي خلالها ثم يثبت المشهد لو طال الكلام
DESIGN = [d - st for st, d in BEATS]
AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')

ARABIC_RANGES = ((0x0600, 0x06FF), (0x0750, 0x077F), (0xFB50, 0xFDFF), (0xFE70, 0xFEFF))


def has_arabic_letters(text: str) -> bool:
    """الأرقام العربية-الهندية ليست نصًّا عربيًا لاتجاه السطر."""
    return any(is_arabic(ch) and not ('\u0660' <= ch <= '\u0669') for ch in text)


def is_arabic(ch: str) -> bool:
    o = ord(ch)
    return any(lo <= o <= hi for lo, hi in ARABIC_RANGES) or 0x0660 <= o <= 0x0669


# ── التشكيل والرسم ──────────────────────────────────────────────────────────
class Face:
    """ملف خطّ واحد بحجم ثابت: HarfBuzz للشكل، FreeType للتنقيط."""

    def __init__(self, path: Path, px: int, weight: int):
        self.px = px
        self.upem = hb.Face(hb.Blob.from_file_path(str(path))).upem
        self.hb = hb.Font(hb.Face(hb.Blob.from_file_path(str(path))))
        self.hb.scale = (self.upem, self.upem)
        self.hb.set_variations({'wght': weight})
        self.ft = freetype.Face(str(path))
        self.ft.set_pixel_sizes(0, px)
        try:
            self.ft.set_var_design_coords([weight])
        except Exception:  # خط ثابت الوزن
            pass

    def shape(self, text: str, direction: str | None = None):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        if direction:
            buf.direction = direction
            buf.script = 'Arab' if direction == 'rtl' else 'Latn'
            buf.language = 'ar' if direction == 'rtl' else 'en'
        hb.shape(self.hb, buf)
        scale = self.px / self.upem
        return [(i.codepoint, p.x_advance * scale, p.x_offset * scale, p.y_offset * scale)
                for i, p in zip(buf.glyph_infos, buf.glyph_positions)]

    def ascender(self) -> float:
        return self.ft.size.ascender / 64

    def descender(self) -> float:
        return self.ft.size.descender / 64


_faces: dict[tuple[int, int, str], Face] = {}
_font_paths: dict[str, Path] = {}


def prepare():
    WORK.mkdir(parents=True, exist_ok=True)
    for name in ('arabic', 'latin'):
        src = FONTS / f'cairo-{name}-wght-normal.woff2'
        dst = WORK / f'cairo-{name}.ttf'
        if not dst.exists():
            from fontTools.ttLib import TTFont
            f = TTFont(str(src))
            f.flavor = None
            f.save(str(dst))
        _font_paths[name] = dst


def face(px: int, weight: int = 700, kind: str = 'arabic') -> Face:
    key = (px, weight, kind)
    if key not in _faces:
        _faces[key] = Face(_font_paths[kind], px, weight)
    return _faces[key]


NEUTRAL = set(' \u00a0\u200f.,;:!?\u060c\u061b\u061f\u00b7\u2014\u2013-+/()[]\u00ab\u00bb"\'…')


def _class(ch: str) -> str:
    if '\u0660' <= ch <= '\u0669' or '0' <= ch <= '9':
        return 'EN'
    if is_arabic(ch):
        return 'R'
    if ch.isalpha():
        return 'L'
    return 'N'


def segments(text: str):
    """تقسيم ثنائي الاتجاه مبسّط: عربي · أرقام · لاتيني، والعناصر المحايدة تتبع جارها."""
    raw = [(_class(ch), ch) for ch in text]
    # دمج أولي
    merged: list[list[str]] = []
    for kind, ch in raw:
        if merged and merged[-1][0] == kind:
            merged[-1][1] += ch
        else:
            merged.append([kind, ch])
    # الفراغات والعلامات تبقى مقاطع مستقلة: الخط العربي في subset Cairo بلا نقطة ولا فاصلة
    for seg in merged:
        if seg[0] == 'N':
            seg[0] = 'SP' if seg[1].strip() == '' else 'PUNCT'
    resolved: list[list[str]] = []
    for seg in merged:
        if resolved and resolved[-1][0] == seg[0]:
            resolved[-1][1] += seg[1]
        else:
            resolved.append(seg)
    return [(kind, chunk) for kind, chunk in resolved]


def shaped(text: str, px: int, weight: int):
    """مقاطع مُشكَّلة بترتيب بصري: [(Face, [(gid, adv, xoff, yoff)...]), ...]"""
    base_rtl = has_arabic_letters(text)
    parts = []
    for kind, chunk in segments(text):
        arabic_digits = any('\u0660' <= c <= '\u0669' for c in chunk)
        use_arabic = kind == 'R' or (kind == 'EN' and arabic_digits)
        f = face(px, weight, 'arabic' if use_arabic else 'latin')
        direction = 'rtl' if kind == 'R' else 'ltr'
        parts.append((f, f.shape(chunk, direction)))
    if base_rtl:
        parts.reverse()
    return parts


def measure(text: str, px: int, weight: int = 700) -> float:
    return sum(adv for _, glyphs in shaped(text, px, weight) for _, adv, _, _ in glyphs)


def render_line(text: str, px: int, weight: int = 700):
    """يجمع النص كسطر واحد: كل مقطع بحبره، والترتيب البصري محسوب."""
    parts = []
    for kind, chunk in segments(text):
        arabic_digits = any('\u0660' <= c <= '\u0669' for c in chunk)
        use_arabic = kind == 'R' or (kind == 'EN' and arabic_digits)
        f = face(px, weight, 'arabic' if use_arabic else 'latin')
        glyphs = f.shape(chunk, 'rtl' if kind == 'R' else 'ltr')
        pen, spots = 0.0, []
        for gid, adv, xoff, yoff in glyphs:
            f.ft.load_glyph(gid, freetype.FT_LOAD_RENDER)
            bm = f.ft.glyph.bitmap
            if bm.width and bm.rows:
                mask = Image.frombytes('L', (bm.width, bm.rows), bytes(bm.buffer))
                spots.append((pen + xoff + f.ft.glyph.bitmap_left, -(yoff + f.ft.glyph.bitmap_top), mask))
            pen += adv
        if not spots:
            parts.append({'kind': kind, 'adv': pen, 'ink': None})
            continue
        x0 = math.floor(min(x for x, _, _ in spots))
        y0 = math.floor(min(y for _, y, _ in spots))
        x1 = math.ceil(max(x + m.width for x, _, m in spots))
        y1 = math.ceil(max(y + m.height for _, y, m in spots))
        ink = Image.new('L', (max(1, x1 - x0), max(1, y1 - y0)), 0)
        for x, y, m in spots:
            ink.paste(255, (int(round(x - x0)), int(round(y - y0))), m)
        parts.append({'kind': kind, 'adv': pen, 'ink': ink, 'dx': x0, 'dy': y0})

    if has_arabic_letters(text):
        parts.reverse()

    pen = 0.0
    placed = []  # (x, dy, ink, kind)
    for part in parts:
        if part['ink'] is None:
            pen += part['adv']
            continue
        placed.append([pen + part['dx'], part['dy'], part['ink'], part['kind']])
        pen += part['adv']

    # في العربية تُلصق العلامة (نقطة/فاصلة) بيسار الكلمة التي تتبعها منطقيًا
    gap = px * 0.07
    for i, item in enumerate(placed[:-1]):
        if item[3] != 'PUNCT':
            continue
        nxt = placed[i + 1]
        if nxt[3] == 'R':
            item[0] = max(item[0], nxt[0] - gap - item[2].width)

    placed = [(x, dy, ink) for x, dy, ink, _ in placed]
    if not placed:
        return None
    x0 = math.floor(min(x for x, _, _ in placed))
    y0 = math.floor(min(y for _, y, _ in placed))
    x1 = math.ceil(max(x + m.width for x, _, m in placed))
    y1 = math.ceil(max(y + m.height for _, y, m in placed))
    line = Image.new('L', (max(1, x1 - x0), max(1, y1 - y0)), 0)
    for x, y, m in placed:
        line.paste(255, (int(round(x - x0)), int(round(y - y0))), m)
    return line, line.width, line.height


def draw_text(layer: Image.Image, xy, text: str, px: int, weight: int = 700,
              color=TEXT, anchor: str = 'mm', alpha: float = 1.0):
    """يرسم نصًا مُشكَّلًا، ويوسّطه بحبره الفعلي لا بصندوق الخط."""
    if alpha <= 0.004 or not text:
        return
    line = render_line(text, max(6, int(px)), weight)
    if not line:
        return
    mask = line[0]
    color = tuple(color[:3])
    x, y = xy
    left = x - mask.width / 2 if anchor[0] == 'm' else (x - mask.width if anchor[0] == 'r' else x)
    top = y - mask.height / 2 if anchor[1] == 'm' else (y if anchor[1] == 't' else y - mask.height)
    tile = Image.new('RGBA', mask.size, (*color, 255))
    tile.putalpha(mask.point(lambda v: int(v * alpha)))
    layer.alpha_composite(tile, (int(round(left)), int(round(top))))


def measure(text: str, px: int, weight: int = 700) -> float:
    return sum(adv for _, glyphs in shaped(text, px, weight) for _, adv, _, _ in glyphs)


def render_ink(text: str, px: int, weight: int = 700):
    """يبني قناع حبر للنص: (mask, ink_w, ink_h)."""
    placements = []
    pen = 0.0
    for f, glyphs in shaped(text, px, weight):
        for gid, adv, xoff, yoff in glyphs:
            f.ft.load_glyph(gid, freetype.FT_LOAD_RENDER)
            bm = f.ft.glyph.bitmap
            if bm.width and bm.rows:
                mask = Image.frombytes('L', (bm.width, bm.rows), bytes(bm.buffer))
                placements.append((pen + xoff + f.ft.glyph.bitmap_left,
                                   -(yoff + f.ft.glyph.bitmap_top), mask))
            pen += adv
    if not placements:
        return None
    x0 = math.floor(min(x for x, _, _ in placements))
    y0 = math.floor(min(y for _, y, _ in placements))
    x1 = math.ceil(max(x + m.width for x, _, m in placements))
    y1 = math.ceil(max(y + m.height for _, y, m in placements))
    ink = Image.new('L', (max(1, x1 - x0), max(1, y1 - y0)), 0)
    for x, y, m in placements:
        ink.paste(255, (int(round(x - x0)), int(round(y - y0))), m)
    return ink, ink.width, ink.height


def draw_text(layer: Image.Image, xy, text: str, px: int, weight: int = 700,
              color=TEXT, anchor: str = 'mm', alpha: float = 1.0):
    """يرسم نصًا مُشكَّلًا، ويوسّطه بحبره الفعلي لا بصندوق الخط."""
    if alpha <= 0.004 or not text:
        return
    ink = render_ink(text, max(6, int(px)), weight)
    if not ink:
        return
    mask = ink[0]
    color = tuple(color[:3])
    x, y = xy
    left = x - mask.width / 2 if anchor[0] == 'm' else (x - mask.width if anchor[0] == 'r' else x)
    top = y - mask.height / 2 if anchor[1] == 'm' else (y if anchor[1] == 't' else y - mask.height)
    tile = Image.new('RGBA', mask.size, (*color, 255))
    tile.putalpha(mask.point(lambda v: int(v * alpha)))
    layer.alpha_composite(tile, (int(round(left)), int(round(top))))


def measure(text: str, px: int, weight: int = 700) -> float:
    line = render_line(text, max(6, int(px)), weight)
    return line[1] if line else 0.0


# ── أدوات المشهد ────────────────────────────────────────────────────────────
def ease_out(t: float) -> float:
    return 1 - (1 - max(0.0, min(1.0, t))) ** 3


def ease_in_out(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


def configure(beats) -> None:
    """يعيد ضبط مدد المشاهد، فتتبع الصوت بدل توقيت ثابت."""
    global BEATS, DURATION, DESIGN
    t = 0.0
    BEATS = []
    for d in beats:
        BEATS.append((t, t + d))
        t += d
    DURATION = t


def span(p: float, start: float, length: float = 0.3) -> float:
    return max(0.0, min(1.0, (p - start) / length))


def paste(canvas: Image.Image, l: Image.Image, alpha: float):
    if alpha >= 0.999:
        canvas.alpha_composite(l)
    elif alpha > 0.002:
        l.putalpha(l.getchannel('A').point(lambda v: int(v * alpha)))
        canvas.alpha_composite(l)


def rounded(draw, box, radius, fill=None, outline=None, width=3):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


_bg: Image.Image | None = None


def background() -> Image.Image:
    global _bg
    if _bg is not None and _bg.size == (W, H):
        return _bg.copy()
    base = Image.new('RGBA', (W, H), (*BG, 255))
    glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    for i in range(60):
        r = 900 - i * 12
        g.ellipse([W * 0.88 - r, -r * 0.6, W * 0.88 + r, r * 0.95], fill=(*ACCENT_SOFT, 4 + i // 6))
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(80)))
    _bg = base
    return base.copy()


MARK = [(8, 26), (17, 26), (22, 13), (32, 13)]


def draw_mark(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float,
              color, progress: float = 1.0):
    s = size / 40.0
    stroke = 4.2 * s
    pts = [(cx + (x - 20) * s, cy + (y - 20) * s) for x, y in MARK]
    seg = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    lengths = [math.dist(a, b) for a, b in seg]
    budget = sum(lengths) * max(0.0, min(1.0, progress))
    for (a, b), ln in zip(seg, lengths):
        if budget <= 0:
            break
        if budget >= ln:
            draw.line([a, b], fill=color, width=int(stroke), joint='curve')
        else:
            t = budget / ln
            draw.line([a, (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)], fill=color, width=int(stroke))
        budget -= ln
    for a, b in seg:
        for p in (a, b):
            draw.ellipse([p[0] - stroke / 2, p[1] - stroke / 2, p[0] + stroke / 2, p[1] + stroke / 2], fill=color)
    if progress > 0.72:
        a2 = span((progress - 0.72) / 0.28, 0, 1)
        r = 2.3 * s
        draw.ellipse([cx + 12 * s - r, cy + 6 * s - r, cx + 12 * s + r, cy + 6 * s + r],
                     fill=(*color[:3], int(255 * a2)))


def chip(layer: Image.Image, xy, body: str, px=36, pad=(30, 16), fill=None, border=RULE,
         color=MUTED, alpha=1.0, left=False):
    d = ImageDraw.Draw(layer)
    w = measure(body, px, 600)
    h = px + pad[1] * 2
    x, y = xy
    box = [x, y - h / 2, x + w + pad[0] * 2, y + h / 2] if left else \
          [x - w / 2 - pad[0], y - h / 2, x + w / 2 + pad[0], y + h / 2]
    rounded(d, box, h / 2, fill=fill or (0, 0, 0, 0), outline=(*border, int(255 * alpha)), width=2)
    draw_text(layer, (box[0] + pad[0], y - 2), body, px, 600, color, 'lm', alpha)


# ── المشاهد ─────────────────────────────────────────────────────────────────
def beat_intro(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(l)
    mark_p = ease_in_out(span(p, 0.05, 0.45))
    rise = 24 * (1 - ease_out(span(p, 0.02, 0.5)))
    draw_mark(d, W / 2, 730 + rise, 215, (*ACCENT, 255), mark_p)

    a = ease_out(span(p, 0.3, 0.3))
    draw_text(l, (W / 2, 975 + 20 * (1 - a)), 'مسار', 200, 800, TEXT, 'mm', a)

    a2 = ease_out(span(p, 0.42, 0.3))
    draw_text(l, (W / 2, 1130 + 14 * (1 - a2)), 'مساحة لتنظيم يومك', 56, 500, MUTED, 'mm', a2)

    a3 = ease_out(span(p, 0.55, 0.3))
    draw_text(l, (W / 2, 1300 + 10 * (1 - a3)), 'عربية أولًا · بلا إنترنت · بياناتك عندك', 37, 600, ACCENT, 'mm', 0.85 * a3)
    return l


def beat_privacy(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    a = ease_out(span(p, 0.02, 0.25))
    draw_text(l, (W / 2, 600 + 20 * (1 - a)), 'بلا حساب.', 102, 800, TEXT, 'mm', a)
    a2 = ease_out(span(p, 0.12, 0.25))
    draw_text(l, (W / 2, 745 + 20 * (1 - a2)), 'بلا سحابة.', 102, 800, ACCENT, 'mm', a2)
    a3 = ease_out(span(p, 0.24, 0.25))
    draw_text(l, (W / 2, 890 + 20 * (1 - a3)), 'بلا إنترنت.', 102, 800, TEXT, 'mm', a3)
    a4 = ease_out(span(p, 0.36, 0.25))
    draw_text(l, (W / 2, 1010 + 12 * (1 - a4)), 'كل شي على جهازك، ولا شي عندنا.', 44, 500, MUTED, 'mm', 0.95 * a4)

    d = ImageDraw.Draw(l)
    rows = ['لا تسجيل ولا بريد', 'بياناتك في ملف واحد', 'لا تحليلات ولا إعلانات']
    for i, body in enumerate(rows):
        rp = ease_out(span(p, 0.46 + i * 0.12, 0.28))
        if rp <= 0:
            continue
        y = 1230 + i * 130 + 22 * (1 - rp)
        cx = W - 170
        d.ellipse([cx - 26, y - 26, cx + 26, y + 26], fill=(*ACCENT_SOFT, int(255 * rp)),
                  outline=(*ACCENT, int(255 * rp)), width=3)
        d.line([cx - 11, y, cx - 2, y + 9], fill=(*ACCENT, int(255 * rp)), width=6)
        d.line([cx - 2, y + 9, cx + 12, y - 8], fill=(*ACCENT, int(255 * rp)), width=6)
        draw_text(l, (cx - 54, y), body, 48, 600, TEXT, 'rm', rp)
    return l


def beat_tasks(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(l)
    a = ease_out(span(p, 0.02, 0.22))
    lift = -18 * ease_out(span(p, 0.0, 0.6))
    rounded(d, [110, 470 + lift, 970, 1330 + lift], 46,
            fill=(*SURFACE, int(255 * a)), outline=(*RULE, int(255 * a)), width=3)
    draw_text(l, (930, 552 + lift), 'اليوم', 58, 700, TEXT, 'rm', a)
    chip(l, (152, 556 + lift), 'الأحد ١٠ ديسمبر', 30, pad=(26, 13), left=True,
         fill=(*RAISED, int(210 * a)), color=MUTED, alpha=a)
    d.line([140, 618 + lift, 940, 618 + lift], fill=(*RULE, int(190 * a)), width=2)

    rows = ['اقرأ ١٠ صفحات', 'راجع خطة الأسبوع', 'اتصل بأمي', '١٥ دقيقة تركيز']
    done = 0
    for i, body in enumerate(rows):
        rowp = ease_out(span(p, 0.16 + i * 0.09, 0.2))
        tick = ease_in_out(span(p, 0.34 + i * 0.12, 0.22))
        done = sum(1 for j in range(len(rows)) if p > 0.44 + j * 0.12)
        y = 700 + i * 128 + lift + 20 * (1 - rowp)
        sx, size = 890, 30
        rounded(d, [sx - size, y - size, sx + size, y + size], 18,
                fill=(*ACCENT_SOFT, int(255 * min(1, tick))) if tick > 0 else None,
                outline=(*(ACCENT if tick > 0.5 else RULE), int(255 * rowp)), width=3)
        if tick > 0.15:
            d.line([sx - 13, y - 1, sx - 4, y + 10], fill=(*ACCENT, int(255 * tick)), width=6)
            d.line([sx - 4, y + 10, sx + 14, y - 11], fill=(*ACCENT, int(255 * tick)), width=6)
        draw_text(l, (sx - 62, y), body, 46, 600, MUTED if tick > 0.5 else TEXT, 'rm', rowp)
        if tick > 0.6:
            w = measure(body, 46, 600)
            d.line([sx - 62 - w, y + 2, sx - 62, y + 2], fill=(*MUTED, int(190 * tick)), width=3)

    bar_a = ease_out(span(p, 0.3, 0.2))
    rounded(d, [150, 1196 + lift, 930, 1218 + lift], 11, fill=(*RAISED, int(255 * bar_a)))
    if done:
        fillw = 150 + (930 - 150) * (done / len(rows))
        rounded(d, [150, 1196 + lift, max(162, fillw), 1218 + lift], 11, fill=(*ACCENT, int(255 * bar_a)))
    summary = f'{done} من {len(rows)} مهام اليوم'.translate(AR_DIGITS)
    draw_text(l, (W / 2, 1272 + lift), summary, 34, 600, MUTED, 'mm', 0.95 * bar_a)
    return l


def beat_focus(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(l)
    a = ease_out(span(p, 0.02, 0.25))
    cx, cy, r = W / 2, 860, 300
    d.arc([cx - r, cy - r, cx + r, cy + r], 0, 360, fill=(*RULE, int(255 * a)), width=28)
    sweep = 360 * 0.62 * ease_in_out(span(p, 0.15, 0.75))
    if sweep > 1:
        d.arc([cx - r, cy - r, cx + r, cy + r], -90, -90 + sweep, fill=(*ACCENT, 255), width=28)

    remaining = 25 * 60 - int(38 * span(p, 0.1, 0.8))
    clock = f'{remaining // 60:02d}:{remaining % 60:02d}'.translate(AR_DIGITS)
    draw_text(l, (cx, cy - 18), clock, 146, 700, TEXT, 'mm', a)
    draw_text(l, (cx, cy + 100), 'جلسة تركيز', 42, 500, MUTED, 'mm', 0.95 * a)

    chips = ['٤ جلسات اليوم', '١٠٠ دقيقة', 'سلسلة ٦ أيام']
    for i, body in enumerate(chips):
        cp = ease_out(span(p, 0.34 + i * 0.07, 0.22))
        if cp <= 0:
            continue
        chip(l, (W / 2 + (i - 1) * 340, 1320 + 22 * (1 - cp)), body, 29, pad=(24, 13),
             fill=(*RAISED, int(225 * cp)), color=TEXT, alpha=cp)
    return l


def beat_data(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(l)
    a = ease_out(span(p, 0.02, 0.25))
    draw_text(l, (W / 2, 600 + 20 * (1 - a)), 'بياناتك عندك', 104, 800, TEXT, 'mm', a)

    fp = ease_out(span(p, 0.12, 0.3))
    if fp > 0:
        x0, y0, x1, y1 = W / 2 - 230, 740, W / 2 + 230, 1120
        fold = 78
        d.polygon([(x0, y0), (x1 - fold, y0), (x1, y0 + fold), (x1, y1), (x0, y1)],
                  fill=(*SURFACE, int(255 * fp)), outline=(*RULE, int(255 * fp)))
        d.line([x1 - fold, y0, x1 - fold, y0 + fold, x1, y0 + fold], fill=(*RULE, int(255 * fp)), width=3)
        for i in range(4):
            yy = y0 + 195 + i * 48
            d.line([x0 + 44, yy, x1 - 44, yy], fill=(*RULE, int(235 * fp)), width=3)
        draw_text(l, (W / 2, y0 + 105), 'life.sqlite', 52, 600, ACCENT, 'mm', fp)

    rows = ['نسخة تلقائية كل يوم', 'تصدير JSON بضغطة', 'استعادة آمنة مع نسخة أمان']
    for i, body in enumerate(rows):
        rp = ease_out(span(p, 0.3 + i * 0.1, 0.25))
        if rp <= 0:
            continue
        y = 1245 + i * 112 + 18 * (1 - rp)
        box_x = 930
        rounded(d, [box_x - 24, y - 24, box_x + 24, y + 24], 13, outline=(*ACCENT, int(255 * rp)), width=3)
        d.line([box_x - 10, y, box_x - 2, y + 9], fill=(*ACCENT, int(255 * rp)), width=5)
        d.line([box_x - 2, y + 9, box_x + 12, y - 8], fill=(*ACCENT, int(255 * rp)), width=5)
        draw_text(l, (box_x - 54, y), body, 40, 600, TEXT, 'rm', rp)
    return l


def beat_outro(p: float) -> Image.Image:
    l = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(l)
    a = ease_out(span(p, 0.02, 0.25))
    draw_mark(d, W / 2, 700, 130, (*ACCENT, int(255 * a)), 1.0)
    a1 = ease_out(span(p, 0.08, 0.28))
    draw_text(l, (W / 2, 880 + 16 * (1 - a1)), 'مسار', 164, 800, TEXT, 'mm', a1)
    a2 = ease_out(span(p, 0.2, 0.28))
    draw_text(l, (W / 2, 1010 + 12 * (1 - a2)), 'مساحة لتنظيم يومك', 50, 500, MUTED, 'mm', a2)
    a3 = ease_out(span(p, 0.32, 0.3))
    if a3 > 0:
        chip(l, (W / 2, 1175), 'github.com/samsemmmjm-svg/life-os', 32,
             fill=(*RAISED, int(235 * a3)), color=(*TEXT, 255), alpha=a3)
    a4 = ease_out(span(p, 0.45, 0.3))
    draw_text(l, (W / 2, 1310), 'مجاني · مفتوح المصدر · بلا حساب', 38, 600, ACCENT, 'mm', 0.85 * a4)
    return l


BEAT_FUNCS = [beat_intro, beat_privacy, beat_tasks, beat_focus, beat_data, beat_outro]


def frame_at(t: float) -> Image.Image:
    canvas = background()
    for (start, end), fn in zip(BEATS, BEAT_FUNCS):
        if not (start - 0.35 <= t <= end + 0.35):
            continue
        p = (t - start) / (end - start)
        alpha = min(ease_out(span(p, -0.06, 0.14)), 1 - ease_in_out(span(p, 0.93, 0.07)))
        if alpha <= 0.002:
            continue
        # الحركة تُقاس بزمن التصميم، فلا تتمطّط إذا طال التعليق
        design = DESIGN[BEAT_FUNCS.index(fn)]
        local = min(1.0, p * (end - start) / design) if design > 0 else p
        paste(canvas, fn(local), alpha)
    return canvas.convert('RGB')


def stills():
    prepare()
    for i, t in enumerate([1.6, 3.4, 6.4, 7.6, 11.2, 16.4, 21.0, 25.4]):
        frame_at(t).save(ROOT / f'still-{i:02d}.png')
        print('still', i, t)


def social() -> Image.Image:
    w0, h0 = W, H
    globals()['W'], globals()['H'] = 1280, 640
    canvas = Image.new('RGBA', (1280, 640), (*BG, 255))
    d = ImageDraw.Draw(canvas)
    glow = Image.new('RGBA', (1280, 640), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    for i in range(40):
        r = 700 - i * 14
        g.ellipse([1150 - r, -r * 0.7, 1150 + r, r * 0.9], fill=(*ACCENT_SOFT, 5 + i // 5))
    canvas.alpha_composite(glow.filter(ImageFilter.GaussianBlur(70)))
    draw_mark(d, 1150, 214, 140, (*ACCENT, 255))
    draw_text(canvas, (1040, 214), 'مسار', 108, 800, TEXT, 'rm', 1)
    draw_text(canvas, (1040, 330), 'مساحة لتنظيم يومك', 44, 500, MUTED, 'rm', 1)
    draw_text(canvas, (1040, 425), 'عربية أولًا · بلا إنترنت · بياناتك عندك', 34, 600, ACCENT, 'rm', 0.9)
    d.line([100, 505, 1180, 505], fill=(*RULE, 200), width=2)
    draw_text(canvas, (1180, 560), 'مهام · ملاحظات · عادات · تركيز', 32, 600, MUTED, 'rm', 1)
    globals()['W'], globals()['H'] = w0, h0
    return canvas.convert('RGB')


def video(out: Path | None = None, quiet: bool = False):
    prepare()
    frames = WORK / 'frames'
    if frames.exists():
        shutil.rmtree(frames)
    frames.mkdir(parents=True)
    total = int(DURATION * FPS)
    for i in range(total):
        frame_at(i / FPS).save(frames / f'f{i:04d}.jpg', quality=94, subsampling=0)
        if i % 90 == 0 and not quiet:
            print(f'  frame {i}/{total}', flush=True)
    import imageio_ffmpeg
    exe = imageio_ffmpeg.get_ffmpeg_exe()
    out = out or (ROOT / 'trailer.mp4')
    subprocess.run([
        exe, '-y', '-loglevel', 'error', '-framerate', str(FPS),
        '-i', str(frames / 'f%04d.jpg'),
        '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-crf', '20', '-preset', 'medium', '-movflags', '+faststart',
        '-r', str(FPS), str(out),
    ], check=True)
    print('video', out, f'{out.stat().st_size / 1e6:.1f} MB')
    shutil.rmtree(frames)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--stills', action='store_true')
    ap.add_argument('--no-video', action='store_true')
    args = ap.parse_args()
    if args.stills:
        stills()
        sys.exit(0)
    prepare()
    frame_at(2.2).save(ROOT / 'poster.png')
    social().save(ROOT / 'social-preview.png')
    print('poster + social saved')
    if not args.no_video:
        video()
