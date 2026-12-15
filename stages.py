#!/usr/bin/env python3
"""Pixel-art stage backgrounds, 640x360, Power Warriors flavour."""
import os, math, random
from PIL import Image

OUT = 'game/assets'
os.makedirs(OUT, exist_ok=True)

WW, WH = 640, 360
SKY_H = 250


def new_sky(top, mid, bottom):
    img = Image.new('RGB', (WW, WH), bottom)
    px = img.load()
    for y in range(WH):
        if y < SKY_H:
            t = y / SKY_H
            # two-stop gradient
            if t < 0.55:
                f = t / 0.55
                c = tuple(int(top[i] + (mid[i] - top[i]) * f) for i in range(3))
            else:
                f = (t - 0.55) / 0.45
                c = tuple(int(mid[i] + (bottom[i] - mid[i]) * f) for i in range(3))
        else:
            c = bottom
        for x in range(WW):
            px[x, y] = c
    return img


def dither(img, y0, y1, c, density=0.5):
    px = img.load()
    for y in range(y0, y1):
        for x in range(WW):
            if (x + y) % 2 == 0 and random.random() < density:
                px[x, y] = c


def rocks(img, ybase, col, hi, lo, seed=1, count=14):
    random.seed(seed)
    px = img.load()
    for _ in range(count):
        cx = random.randint(-40, WW + 40)
        w = random.randint(40, 130)
        h = random.randint(25, 90)
        for x in range(cx - w, cx + w):
            if not (0 <= x < WW):
                continue
            t = (x - cx) / w
            hh = int(h * (1 - abs(t) ** 1.7))
            for y in range(ybase - hh, ybase):
                if 0 <= y < WH:
                    px[x, y] = col
                    if x > cx + w * 0.25:
                        px[x, y] = lo
            for y in range(ybase - hh, ybase - hh + 3):
                if 0 <= y < WH and 0 <= x < WW:
                    px[x, y] = hi


def ground(img, y, c_top, c_body, c_line):
    px = img.load()
    for x in range(WW):
        px[x, y] = c_line
        for yy in range(y + 1, WH):
            px[x, yy] = c_body if (yy - y) % 9 < 6 else c_top
        # scattered pebbles
    random.seed(7)
    for _ in range(260):
        x = random.randint(0, WW - 1)
        yy = random.randint(y + 2, WH - 1)
        px[x, yy] = c_top


def stage_rocky(path):
    """Canyon / wasteland like Power Warriors' default arena."""
    img = new_sky((44, 34, 74), (140, 74, 96), (232, 140, 96))
    px = img.load()
    # sun
    for y in range(60, 130):
        for x in range(430, 500):
            if (x - 465) ** 2 + (y - 95) ** 2 < 30 ** 2:
                px[x, y] = (255, 214, 140)
    # far mountains
    rocks(img, 250, (86, 58, 92), (108, 74, 110), (62, 40, 70), seed=3, count=10)
    rocks(img, 258, (110, 66, 78), (134, 84, 92), (78, 46, 58), seed=5, count=12)
    dither(img, 190, 258, (150, 96, 100), 0.25)
    rocks(img, 300, (150, 96, 72), (176, 120, 88), (104, 62, 48), seed=11, count=8)
    ground(img, 300, (120, 78, 56), (86, 54, 40), (156, 104, 70))
    img.save(path)


def stage_namek(path):
    img = new_sky((22, 60, 78), (48, 134, 120), (168, 220, 150))
    px = img.load()
    # three suns
    for (sx, sy, r) in ((110, 60, 18), (300, 40, 13), (520, 78, 22)):
        for y in range(sy - r, sy + r):
            for x in range(sx - r, sx + r):
                if (x - sx) ** 2 + (y - sy) ** 2 < r * r:
                    px[x, y] = (255, 250, 210)
    rocks(img, 252, (36, 92, 88), (58, 120, 108), (24, 66, 68), seed=21, count=11)
    # namekian trees - thin stalks
    random.seed(4)
    for _ in range(9):
        x = random.randint(20, WW - 20)
        h = random.randint(60, 110)
        for y in range(250 - h, 250):
            px[x, y] = (46, 104, 82)
            px[x + 1, y] = (66, 132, 96)
        for y in range(250 - h, 250 - h + 16):
            for xx in range(x - 7, x + 9):
                if 0 <= xx < WW:
                    px[xx, y] = (58, 126, 92) if (xx + y) % 3 else (78, 152, 104)
    ground(img, 300, (96, 140, 96), (56, 96, 68), (140, 190, 132))
    img.save(path)


def stage_arena(path):
    """World Tournament style stone ring."""
    img = new_sky((30, 40, 90), (86, 116, 176), (176, 206, 226))
    px = img.load()
    # crowd blocks
    random.seed(9)
    for row in range(4):
        y0 = 150 + row * 26
        for x in range(0, WW, 12):
            col = random.choice([(60, 70, 110), (76, 88, 128), (52, 60, 96)])
            for y in range(y0, y0 + 22):
                for xx in range(x, min(x + 11, WW)):
                    px[xx, y] = col
            for y in range(y0 + 2, y0 + 8):
                for xx in range(x + 2, min(x + 7, WW)):
                    px[xx, y] = (206, 176, 150)
    rocks(img, 250, (120, 120, 140), (150, 150, 170), (92, 92, 112), seed=31, count=6)
    # stone platform
    for y in range(300, WH):
        for x in range(WW):
            shade = 150 + ((x // 24) % 2) * 12 + ((y // 12) % 2) * 8
            px[x, y] = (shade, shade - 12, shade - 30)
    for x in range(0, WW, 48):
        for y in range(300, WH):
            px[x, y] = (110, 96, 84)
    img.save(path)


def stage_space(path):
    """Dark space / destroyed planet, purple energy."""
    img = new_sky((14, 10, 30), (44, 22, 66), (86, 40, 96))
    px = img.load()
    random.seed(13)
    for _ in range(300):
        x, y = random.randint(0, WW - 1), random.randint(0, 240)
        px[x, y] = random.choice([(255, 255, 255), (200, 200, 255), (255, 230, 180)])
    # planet
    for y in range(60, 210):
        for x in range(400, 620):
            d = (x - 510) ** 2 + (y - 135) ** 2
            if d < 90 ** 2:
                px[x, y] = (72, 40, 96) if (x * 3 + y) % 17 else (96, 56, 124)
    rocks(img, 260, (60, 30, 84), (86, 46, 118), (40, 20, 60), seed=17, count=9)
    ground(img, 300, (70, 44, 92), (38, 22, 52), (104, 68, 132))
    img.save(path)


if __name__ == '__main__':
    stage_rocky(os.path.join(OUT, 'bg_rocky.png'))
    stage_namek(os.path.join(OUT, 'bg_namek.png'))
    stage_arena(os.path.join(OUT, 'bg_arena.png'))
    stage_space(os.path.join(OUT, 'bg_space.png'))
    print('stages exported')
