#!/usr/bin/env python3
"""Special-move VFX drawn on a wide canvas (240x96) so beams can stretch."""
import os, math
from PIL import Image
from sprite_gen import Grid, PAL

OUT = 'game/assets'
os.makedirs(OUT, exist_ok=True)

PAL.update({
    'C': (86, 214, 255),   # cyan
    'c': (36, 140, 220),   # cyan shade
    'V': (186, 96, 255),   # violet
    'v': (110, 40, 190),   # violet shade
    'A': (255, 226, 120),  # aura light
    'a': (255, 170, 40),   # aura deep
    'F': (255, 248, 220),  # flash core
    'X': (255, 120, 60),   # fire
    'N': (30, 60, 130),    # deep beam edge
})

FXW, FXH = 420, 64      # beam canvas: beam axis at y = 32, muzzle at x = 0
AXIS = 32
MUZZLE = 10


def save(grid, name):
    grid.image(1).save(os.path.join(OUT, name))


def orb(g, cx, cy, r, core, mid, rim):
    g.ell(cx, cy, r + 1.4, r + 1.4, rim)
    g.ell(cx, cy, r, r, mid)
    g.ell(cx, cy, r * 0.6, r * 0.6, core)
    g.ell(cx - r * 0.2, cy - r * 0.2, max(1, r * 0.3), max(1, r * 0.3), 'W')


def beam(g, x0, y0, length, half, core, mid, rim, deep):
    for i in range(length):
        x = x0 + i
        f = i / float(max(1, length - 1))
        hh = half * (0.62 + 0.75 * f)
        g.rect(x, y0 - hh, x, y0 + hh, deep)
        g.rect(x, y0 - hh + 1, x, y0 + hh - 1, rim)
        g.rect(x, y0 - hh + 2, x, y0 + hh - 2, mid)
        g.rect(x, y0 - hh * 0.38, x, y0 + hh * 0.38, core)
    for i in range(0, length, 3):
        x = x0 + i
        f = i / float(max(1, length - 1))
        hh = half * (0.62 + 0.75 * f)
        for s in (-1, 1):
            g.px(x, y0 + s * (hh + 1), rim)
    # head burst
    hx = x0 + length
    hh = half * 1.35
    g.ell(hx, y0, hh + 2, hh + 2, deep)
    g.ell(hx, y0, hh + 0.5, hh + 0.5, rim)
    g.ell(hx, y0, hh - 2, hh - 2, mid)
    g.ell(hx, y0, hh - 4, hh - 4, core)
    g.ell(hx, y0, max(1, hh - 7), max(1, hh - 7), 'W')
    for k in range(10):
        ang = math.radians(k * 36 + 8)
        for t in range(3, 9):
            g.px(hx + math.cos(ang) * (hh + t * 0.8),
                 y0 + math.sin(ang) * (hh + t * 0.8), mid)


def kamehameha_frames():
    out = []
    for i, r in enumerate((3.0, 4.6, 6.2, 7.6)):
        g = Grid(FXW, FXH)
        orb(g, MUZZLE, AXIS, r, 'W', 'C', 'c')
        for k in range(8):
            ang = math.radians(k * 45 + i * 22)
            g.px(MUZZLE + math.cos(ang) * (r + 3), AXIS + math.sin(ang) * (r + 3), 'C')
        out.append(g)
    for i, L in enumerate((30, 60, 95, 130, 170)):
        g = Grid(FXW, FXH)
        beam(g, MUZZLE, AXIS, L, 8, 'W', 'C', 'c', 'N')
        orb(g, MUZZLE, AXIS, 8, 'W', 'C', 'c')
        out.append(g)
    return out


def galick_frames():
    out = []
    for i, r in enumerate((3.0, 4.6, 6.2, 7.6)):
        g = Grid(FXW, FXH)
        orb(g, MUZZLE, AXIS, r, 'W', 'V', 'v')
        for k in range(8):
            ang = math.radians(k * 45 + i * 30)
            g.px(MUZZLE + math.cos(ang) * (r + 3), AXIS + math.sin(ang) * (r + 3), 'V')
        out.append(g)
    for i, L in enumerate((30, 60, 95, 130, 170)):
        g = Grid(FXW, FXH)
        beam(g, MUZZLE, AXIS, L, 8, 'W', 'V', 'v', 'P')
        orb(g, MUZZLE, AXIS, 8, 'W', 'V', 'v')
        out.append(g)
    return out


def aura_frames(n=8):
    """Body-hugging golden flame aura, drawn BEHIND the character."""
    out = []
    # silhouette half-widths by row (character occupies ~34 wide, head 22)
    # y: 0 head top, 88 feet
    for i in range(n):
        g = Grid(64, 88)
        ph = i * 0.85
        for y in range(2, 88):
            f = y / 87.0
            # profile: small around head, wide around shoulders/torso, tapering at legs
            if f < 0.10:
                prof = 7.0
            elif f < 0.22:
                prof = 10.0 + (f - 0.10) * 40
            elif f < 0.62:
                prof = 14.0 + 3.0 * math.sin((f - 0.22) * 5.0)
            elif f < 0.85:
                prof = 12.0
            else:
                prof = 10.0
            w = prof + 2.2 * math.sin(ph + f * 6.0) + 1.4 * math.sin(ph * 2.3 - f * 4.0)
            for x in range(int(32 - w), int(32 + w) + 1):
                dx = abs(x - 32) / max(1.5, w)
                wob = 0.06 * math.sin(ph * 2.0 + y * 0.55) + 0.03 * math.sin(x * 1.3 + ph)
                if dx > 0.98 + wob:
                    continue
                if dx > 0.80:
                    g.px(x, y, 'a')
                elif dx > 0.60:
                    g.px(x, y, 'A')
                elif dx > 0.42:
                    g.px(x, y, 'F' if y % 5 else 'A')
        # short licks along the outer edge (not above the head)
        for k in range(9):
            ly = 8 + k * 9
            side = -1 if k % 2 == 0 else 1
            spread = 15 + 2 * math.sin(ph + k)
            for t in range(4):
                g.px(32 + side * (spread + t), ly + t * 0.6, 'a' if t else 'A')
        # rising sparks
        for k in range(9):
            sx = 32 + 17 * math.sin(ph * 1.4 + k * 2.3)
            sy = 86 - ((k * 9 + (i * 4) % 9) % 80)
            if 2 <= sy < 88:
                g.px(sx, sy, 'F')
        out.append(g)
    return out


if __name__ == '__main__':
    for i, g in enumerate(kamehameha_frames()):
        save(g, f'fx_kame_{i}.png')
    for i, g in enumerate(galick_frames()):
        save(g, f'fx_galick_{i}.png')
    for i, g in enumerate(aura_frames()):
        save(g, f'fx_aura_{i}.png')
    print('effects exported')
