"""Pre-flight gate: catches the things that ruin an explainer before we render 1800 frames."""
import json, os, sys
from fontTools.ttLib import TTFont
import arabic_reshaper
from bidi.algorithm import get_display

sys.path.insert(0, "src")
from engine import load_scene, ar

MIN_CONTRAST = 4.5
SAFE = 0.05


def lum(c):
    c = [x / 255 for x in c]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def contrast(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def main(path):
    scene = load_scene(path)
    shots = scene["shots"]
    total = sum(s["dur"] for s in shots)
    blocks, warns = [], []

    # ML1 length sanity
    if total > 90:
        warns.append(f"ML1 {total:.1f}s is long for a single-reel explainer")

    # ML2 every beat has time to be read (3 words/s + 0.5s)
    for s in shots:
        words = sum(len(l.split()) for l in s.get("title", [])) + len((s.get("note") or "").split())
        need = 0.5 + words / 3.0
        if need > s["dur"]:
            blocks.append(f"ML2 {s['id']}: {words} words need {need:.1f}s, shot is {s['dur']:.1f}s")

    # ML5 contrast of the palette
    ink, bg = (236, 244, 250), (6, 8, 11)
    dim = (126, 150, 170)
    amber = (255, 122, 47)
    for name, col in (("ink", ink), ("dim", dim), ("amber", amber)):
        c = contrast(col, bg)
        if c < MIN_CONTRAST:
            blocks.append(f"ML5 {name} contrast {c:.2f} < {MIN_CONTRAST}")

    # ML12 module payloads must be renderable and readable
    for s in shots:
        vis = s.get("vis")
        if vis == "ladder":
            it = s.get("items", [])
            if not 2 <= len(it) <= 6:
                blocks.append(f"ML12 {s['id']}: ladder wants 2-6 rungs, got {len(it)}")
            for x in it:
                if not x.get("label") or not x.get("value"):
                    blocks.append(f"ML12 {s['id']}: ladder rung missing label/value")
        elif vis == "compare":
            it = s.get("items", [])
            if not 2 <= len(it) <= 4:
                blocks.append(f"ML12 {s['id']}: compare wants 2-4 shares, got {len(it)}")
            tot = sum(x.get("pct", 0) for x in it)
            if abs(tot - 100) > 1.5:
                warns.append(f"ML12 {s['id']}: shares sum to {tot}, not 100")
        elif vis == "grid":
            n, e = len(s.get("nodes", [])), s.get("edges", [])
            if n < 4:
                blocks.append(f"ML12 {s['id']}: grid needs at least 4 nodes")
            for a, b in e:
                if not (0 <= a < n and 0 <= b < n):
                    blocks.append(f"ML12 {s['id']}: edge ({a},{b}) points outside the node list")
        if vis and s.get("clock"):
            warns.append(f"ML12 {s['id']}: module beat ignores 'clock'")
        if vis and len(s.get("title", [])) > 3:
            blocks.append(f"ML12 {s['id']}: module caption over 3 lines collides with the graphic")

    # ML13 every beat must have its narration file on disk
    for s in shots:
        vo = s.get("vo")
        if vo and not os.path.exists(vo):
            blocks.append(f"ML13 {s['id']}: missing narration {vo}")

    # ML10 glyph coverage — the bug that shipped tofu boxes
    for font in ("NotoKufi.ttf", "Amiri-Regular.ttf"):
        cmap = TTFont(f"fonts/{font}").getBestCmap()
        for s in shots:
            chunks = list(s.get("title", [])) + [s.get("note") or "", s.get("kicker") or "", s.get("chapter") or "", s.get("clock") or ""]
            for chunk in chunks:
                if not chunk:
                    continue
                for ch in ar(chunk):
                    if ch.strip() and ord(ch) not in cmap:
                        blocks.append(f"ML10 {font} missing U+{ord(ch):04X} in {s['id']}: {chunk[:24]}")
                        break

    # ML8 safe area — headline width must fit inside 90%
    from PIL import ImageFont
    f = ImageFont.truetype("fonts/NotoKufi.ttf", 98)
    for s in shots:
        for line in s.get("title", []):
            w = f.getlength(ar(line))
            if w > 1920 * (1 - 2 * SAFE) * 0.94:
                warns.append(f"ML8 {s['id']}: '{line}' is {w:.0f}px wide, tight against the safe area")

    print(f"{len(shots)} shots · {total:.2f}s")
    for w in warns:
        print("  warn  " + w)
    if blocks:
        for b in blocks:
            print("  BLOCK " + b)
        print(f"\nexit 4 — {len(blocks)} blocking issue(s)")
        return 4
    print("  all gates passed")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "scripts/scene_net.json"))
