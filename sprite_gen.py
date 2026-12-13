#!/usr/bin/env python3
"""
Power Warriors style pixel sprite generator.
Draws characters programmatically with a tiny pixel-art drawing library
(lines / triangles / ellipses + automatic outline + shading).

Run: python3 sprite_gen.py
Outputs preview PNGs into ./preview/ so we can visually verify.
"""
from PIL import Image
import os, math

W, H = 64, 88

PAL = {
    '.': None,
    'K': (16, 12, 22),     # outline / black
    'H': (28, 26, 40),     # hair black
    'h': (58, 54, 78),     # hair highlight
    'S': (247, 199, 145),  # skin
    's': (206, 145, 92),   # skin shade
    'O': (247, 141, 32),   # gi orange
    'o': (196, 96, 10),    # gi orange shade
    'D': (232, 118, 20),   # gi orange mid
    'B': (46, 96, 210),    # blue
    'b': (26, 58, 148),    # blue shade
    'W': (245, 245, 250),  # white (armor)
    'w': (188, 190, 205),  # white shade
    'E': (18, 18, 26),     # eye dark
    'e': (240, 240, 250),  # eye white
    'M': (120, 55, 35),    # mouth
    'G': (255, 214, 64),   # gold
    'g': (196, 148, 24),   # gold shade
    'P': (148, 58, 216),   # purple
    'p': (98, 32, 150),    # purple shade
    'Y': (255, 232, 96),   # SSJ hair
    'y': (222, 172, 36),   # SSJ hair shade
    'L': (255, 252, 210),  # SSJ hair highlight
    'T': (56, 200, 176),  # SSJ teal eye
    'R': (214, 40, 40),    # red
    'r': (150, 22, 22),    # red shade
}


class Grid:
    """Character-cell canvas of palette chars."""

    def __init__(self, w=W, h=H, ch='.'):
        self.w, self.h = w, h
        self.d = [[ch for _ in range(w)] for _ in range(h)]

    # ---- primitives ----
    def px(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.d[y][x] = c

    def rect(self, x0, y0, x1, y1, c):
        if x1 < x0:
            x0, x1 = x1, x0
        if y1 < y0:
            y0, y1 = y1, y0
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.px(x, y, c)

    def ell(self, cx, cy, rx, ry, c, y0=None, y1=None):
        for y in range(int(cy - ry), int(cy + ry) + 1):
            if y0 is not None and y < y0:
                continue
            if y1 is not None and y > y1:
                continue
            t = (y - cy) / float(ry) if ry else 0
            if abs(t) > 1:
                continue
            half = rx * math.sqrt(max(0.0, 1 - t * t))
            for x in range(int(cx - half), int(cx + half) + 1):
                self.px(x, y, c)

    def tri(self, p0, p1, p2, c):
        ys = [p0[1], p1[1], p2[1]]
        for y in range(int(min(ys)), int(max(ys)) + 1):
            xs = []
            for a, b in ((p0, p1), (p1, p2), (p2, p0)):
                if a[1] == b[1]:
                    continue
                if min(a[1], b[1]) <= y <= max(a[1], b[1]):
                    t = (y - a[1]) / float(b[1] - a[1])
                    xs.append(a[0] + t * (b[0] - a[0]))
            if len(xs) >= 2:
                for x in range(int(min(xs)), int(max(xs)) + 1):
                    self.px(x, y, c)

    def line(self, p0, p1, c, t=1):
        x0, y0 = p0
        x1, y1 = p1
        steps = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(steps + 1):
            f = i / float(steps)
            x = x0 + (x1 - x0) * f
            y = y0 + (y1 - y0) * f
            if t <= 1:
                self.px(x, y, c)
            else:
                self.rect(x - t / 2, y - t / 2, x + t / 2 - 0.5, y + t / 2 - 0.5, c)

    def limb(self, p0, p1, p2, c, shade=None, t=5):
        """Two-segment limb with highlight on one side and shade on the other."""
        sh = shade or c
        self.line(p0, p1, c, t)
        self.line(p1, p2, c, t)
        # simple direction-aware shading
        for (a, b) in ((p0, p1), (p1, p2)):
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            nx, ny = -dy / L, dx / L
            steps = int(L) + 1
            for i in range(steps + 1):
                f = i / float(steps)
                x = a[0] + dx * f + nx * (t / 2 - 0.5)
                y = a[1] + dy * f + ny * (t / 2 - 0.5)
                self.px(x, y, sh)

    def outline(self, c='K', bg='.'):
        new = [row[:] for row in self.d]
        for y in range(self.h):
            for x in range(self.w):
                if self.d[y][x] != bg:
                    continue
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < self.w and 0 <= ny < self.h:
                        if self.d[ny][nx] not in (bg, c):
                            new[y][x] = c
                            break
        self.d = new

    def mirror_copy(self):
        g = Grid(self.w, self.h)
        for y in range(self.h):
            for x in range(self.w):
                g.d[y][x] = self.d[y][self.w - 1 - x]
        return g

    def image(self, scale=1, bg=None):
        img = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        px = img.load()
        for y in range(self.h):
            for x in range(self.w):
                ch = self.d[y][x]
                c = PAL.get(ch)
                if c:
                    px[x, y] = c + (255,)
        if scale != 1:
            img = img.resize((self.w * scale, self.h * scale), Image.NEAREST)
        if bg:
            base = Image.new('RGBA', img.size, bg + (255,))
            base.alpha_composite(img)
            img = base
        return img


# ------------------------------------------------------------------ #
#                            GOKU                                    #
# ------------------------------------------------------------------ #
def goku_head(g, cx, cy, ssj=False, expr='idle'):
    """cx,cy = centre of face. Draws hair + face with real features."""
    hair = 'Y' if ssj else 'H'
    hair_hi = 'L' if ssj else 'h'
    hair_sh = 'y' if ssj else 'H'

    # skull / hair mass
    g.ell(cx, cy - 2, 11, 12, hair, y0=cy - 14, y1=cy + 2)
    g.rect(cx - 10, cy + 2, cx + 5, cy + 3, hair)          # back of head down to nape

    # Goku spikes: big swept-up spikes around the top
    spikes = [
        ((cx - 10, cy - 8), (cx - 3, cy - 20), (cx - 5, cy - 6)),
        ((cx - 6, cy - 10), (cx - 2, cy - 23), (cx - 2, cy - 6)),
        ((cx - 1, cy - 11), (cx + 4, cy - 24), (cx + 3, cy - 7)),
        ((cx + 4, cy - 10), (cx + 10, cy - 21), (cx + 7, cy - 6)),
        ((cx + 8, cy - 8), (cx + 15, cy - 16), (cx + 10, cy - 3)),
        ((cx - 12, cy - 4), (cx - 17, cy - 11), (cx - 9, cy + 1)),
        ((cx + 10, cy - 6), (cx + 16, cy - 8), (cx + 11, cy + 2)),
    ]
    for a, b, c in spikes:
        g.tri((a[0], a[1]), (b[0], b[1]), (c[0], c[1]), hair)
    if ssj:
        # SSJ hair stands higher & straighter
        for a, b, c in spikes:
            g.tri((a[0], a[1] - 3), (b[0], b[1] - 4), (c[0], c[1] - 2), hair)
        # bright cap only on the very top of the hair, plus shaded side
        g.ell(cx - 2, cy - 15, 6, 5, hair_hi)
        for yy in range(cy - 14, cy + 3):
            g.px(cx - 11, yy, 'y')
            g.px(cx - 10, yy, 'y')

    # face plate
    g.ell(cx - 1, cy + 1, 9, 10, 'S', y0=cy - 6, y1=cy + 10)
    g.rect(cx - 8, cy + 2, cx + 7, cy + 8, 'S')
    # jaw narrowing + shade on the shadow side (left)
    g.ell(cx - 1, cy + 8, 7, 3, 'S')
    for y in range(cy - 5, cy + 11):
        g.px(cx - 8, y, 's')
        g.px(cx - 9, y, 's' if cy - 3 < y < cy + 8 else '.')

    # ear
    g.rect(cx - 8, cy + 2, cx - 7, cy + 5, 's')
    g.px(cx - 8, cy + 3, 'K')

    # ---- eyes (facing right: shift features right a bit) ----
    ey = cy - 1
    iris = 'T' if ssj else 'E'
    # far eye
    g.rect(cx - 4, ey, cx - 2, ey + 2, 'e')
    g.rect(cx - 3, ey, cx - 2, ey + 1, iris)
    # near eye
    g.rect(cx + 2, ey, cx + 5, ey + 2, 'e')
    g.rect(cx + 3, ey, cx + 5, ey + 1, iris)
    g.px(cx + 3, ey, 'K')
    g.px(cx + 2, ey + 1, 'e')
    # brows
    g.rect(cx - 5, ey - 2, cx - 1, ey - 2, 'K')
    g.rect(cx + 1, ey - 2, cx + 6, ey - 2, 'K')
    if expr == 'attack':
        g.rect(cx - 5, ey - 3, cx - 1, ey - 3, 'K')
        g.rect(cx + 1, ey - 3, cx + 6, ey - 3, 'K')

    # nose
    g.px(cx + 1, cy + 3, 's')
    g.px(cx + 2, cy + 3, 's')

    # mouth
    g.rect(cx - 1, cy + 6, cx + 3, cy + 6, 'M')
    g.px(cx + 3, cy + 5, 'M')


def goku_armor(g, cx, cy, dark=False):
    """Gi torso. cy = chest centre."""
    # blue undershirt at the neck
    g.rect(cx - 7, cy - 9, cx + 6, cy - 6, 'B')
    # torso: orange gi
    g.rect(cx - 8, cy - 7, cx + 7, cy + 10, 'O')
    g.ell(cx - 1, cy + 10, 8, 3, 'O')
    # shading on the left side
    for y in range(cy - 7, cy + 13):
        g.px(cx - 8, y, 'o')
        g.px(cx - 7, y, 'o')
    # belt / sash
    g.rect(cx - 8, cy + 8, cx + 7, cy + 11, 'B')
    for x in range(cx - 7, cx + 7, 2):
        g.px(x, cy + 10, 'b')
    # gi collar fold
    g.line((cx - 6, cy - 6), (cx + 5, cy - 6), 'o')


def goku_hand(g, x, y, c='S', sh='s'):
    g.ell(x, y, 2, 2, c)
    g.px(x - 2, y + 1, sh)


def goku_boot(g, x, y):
    """Blue boot with red sole accent."""
    g.rect(x - 4, y - 4, x + 4, y + 1, 'B')
    g.rect(x - 5, y + 2, x + 5, y + 3, 'b')
    g.rect(x - 4, y - 4, x + 4, y - 4, 'W')
    for yy in range(y - 3, y + 2):
        g.px(x + 4, yy, 'b')


def draw_goku(pose='idle', ssj=False, frame=0):
    g = Grid()
    cx = 32
    head_cy = 23 if not ssj else 22
    torso_cy = 44

    # ---- joint table ----
    if pose == 'idle':
        bob = frame
        hip_l, knee_l, foot_l = ((26, 62 + bob), (23, 73 + bob), (22, 84))
        hip_r, knee_r, foot_r = ((38, 62 + bob), (42, 73 + bob), (43, 84))
        sh_far, el_far, hd_far = ((24, 40 + bob), (18, 50 + bob), (16, 60 + bob))
        sh_near, el_near, hd_near = ((41, 40 + bob), (46, 50 + bob), (46, 61 + bob))
        front_leg = 'r'
    elif pose == 'walk':
        s = 1 if frame == 0 else -1
        hip_l, knee_l, foot_l = ((26, 62), (22, 74), (20 + s, 84))
        hip_r, knee_r, foot_r = ((38, 62), (43, 73), (45 - s, 84))
        sh_far, el_far, hd_far = ((24, 40), (17, 47), (14, 56))
        sh_near, el_near, hd_near = ((41, 40), (47, 49), (48, 57))
        front_leg = 'r'
    elif pose == 'punch':
        hip_l, knee_l, foot_l = ((26, 62), (22, 74), (20, 84))
        hip_r, knee_r, foot_r = ((38, 62), (44, 73), (47, 84))
        sh_far, el_far, hd_far = ((24, 42), (22, 50), (24, 58))
        sh_near, el_near, hd_near = ((41, 40), (50, 39), (58, 38))
        front_leg = 'r'
    elif pose == 'kick':
        hip_l, knee_l, foot_l = ((26, 62), (20, 72), (16, 82))
        hip_r, knee_r, foot_r = ((38, 62), (52, 62), (60, 61))
        sh_far, el_far, hd_far = ((24, 40), (20, 50), (22, 59))
        sh_near, el_near, hd_near = ((41, 40), (44, 49), (42, 57))
        front_leg = 'r'
    elif pose == 'jump':
        hip_l, knee_l, foot_l = ((26, 60), (22, 68), (21, 76))
        hip_r, knee_r, foot_r = ((38, 60), (43, 68), (44, 76))
        sh_far, el_far, hd_far = ((24, 39), (16, 34), (12, 26))
        sh_near, el_near, hd_near = ((41, 39), (48, 33), (52, 24))
    elif pose == 'block':
        hip_l, knee_l, foot_l = ((26, 63), (22, 74), (20, 84))
        hip_r, knee_r, foot_r = ((38, 63), (43, 74), (46, 84))
        sh_far, el_far, hd_far = ((25, 42), (31, 40), (38, 38))
        sh_near, el_near, hd_near = ((40, 42), (46, 40), (52, 39))
    elif pose == 'charge':
        hip_l, knee_l, foot_l = ((27, 62), (22, 72), (20, 84))
        hip_r, knee_r, foot_r = ((37, 62), (42, 73), (44, 84))
        sh_far, el_far, hd_far = ((25, 41), (20, 48), (10, 52))
        sh_near, el_near, hd_near = ((40, 41), (46, 47), (56, 50))
        front_leg = 'r'
    elif pose == 'kamehameha':
        hip_l, knee_l, foot_l = ((26, 62), (21, 73), (18, 84))
        hip_r, knee_r, foot_r = ((38, 62), (45, 73), (49, 84))
        sh_far, el_far, hd_far = ((25, 41), (34, 40), (44, 41))
        sh_near, el_near, hd_near = ((40, 41), (48, 42), (57, 43))
        front_leg = 'r'
    elif pose == 'hurt':
        hip_l, knee_l, foot_l = ((27, 63), (23, 75), (21, 85))
        hip_r, knee_r, foot_r = ((38, 63), (43, 75), (45, 85))
        sh_far, el_far, hd_far = ((24, 41), (16, 44), (10, 40))
        sh_near, el_near, hd_near = ((41, 41), (48, 38), (54, 32))
        front_leg = 'r'
    else:  # ko / losе
        hip_l, knee_l, foot_l = ((27, 62), (24, 74), (22, 85))
        hip_r, knee_r, foot_r = ((38, 62), (42, 74), (44, 85))
        sh_far, el_far, hd_far = ((24, 41), (17, 47), (14, 56))
        sh_near, el_near, hd_near = ((41, 41), (48, 47), (51, 56))
        front_leg = 'r'

    if pose == 'hurt' or pose == 'ko':
        torso_cy = 46
        head_cy = 22

    # ---- far arm & far leg first (behind the body) ----
    g.limb(sh_far, el_far, hd_far, 'O', 'o', t=7)
    g.rect(hd_far[0] - 2, hd_far[1] - 2, hd_far[0] + 2, hd_far[1] + 2, 'B')
    goku_hand(g, hd_far[0], hd_far[1] + 1, 's', 's')
    g.limb(hip_l, knee_l, foot_l, 'O', 'o', t=9)
    goku_boot(g, foot_l[0], foot_l[1])

    # ---- torso ----
    goku_armor(g, cx, torso_cy)

    # ---- head ----
    goku_head(g, cx, head_cy, ssj=ssj, expr='attack' if pose in ('punch', 'kick', 'kamehameha') else 'idle')
    # neck
    g.rect(cx - 3, head_cy + 8, cx + 2, torso_cy - 12, 's')

    # ---- near leg & near arm ----
    g.limb(hip_r, knee_r, foot_r, 'D', 'o', t=9)
    goku_boot(g, foot_r[0], foot_r[1])
    g.limb(sh_near, el_near, hd_near, 'D', 'o', t=7)
    # blue wristbands
    wx, wy = hd_near
    g.rect(wx - 3, wy - 3, wx + 3, wy + 3, 'B')
    goku_hand(g, wx, wy + 2)

    g.outline()
    return g


if __name__ == '__main__':
    os.makedirs('preview', exist_ok=True)



# ------------------------------------------------------------------ #
#                           VEGETA                                   #
# ------------------------------------------------------------------ #
def vegeta_head(g, cx, cy, ssj=False, expr='idle'):
    hair = 'Y' if ssj else 'H'
    hi = 'L' if ssj else 'h'

    # hair mass: Vegeta's signature flame hair with a sharp widow's peak
    g.ell(cx, cy - 2, 11, 11, hair, y0=cy - 13, y1=cy + 2)
    # widow's peak: V shape coming down the middle of the forehead
    g.tri((cx - 4, cy - 8), (cx + 4, cy - 8), (cx, cy - 1), hair)
    # tall flame spikes going up
    spikes = [
        ((cx - 9, cy - 6), (cx - 8, cy - 20), (cx - 4, cy - 8)),
        ((cx - 5, cy - 9), (cx - 2, cy - 24), (cx + 1, cy - 9)),
        ((cx, cy - 9), (cx + 6, cy - 23), (cx + 4, cy - 8)),
        ((cx + 5, cy - 7), (cx + 13, cy - 17), (cx + 8, cy - 5)),
        ((cx - 12, cy - 3), (cx - 16, cy - 12), (cx - 8, cy - 1)),
        ((cx + 9, cy - 4), (cx + 17, cy - 6), (cx + 10, cy + 1)),
    ]
    for a, b, c in spikes:
        g.tri(a, b, c, hair)
    if ssj:
        for a, b, c in spikes:
            g.tri((a[0], a[1] - 4), (b[0], b[1] - 5), (c[0], c[1] - 2), hair)
        g.ell(cx - 2, cy - 15, 6, 5, hi)
        for yy in range(cy - 14, cy + 3):
            g.px(cx - 11, yy, 'y')
            g.px(cx - 10, yy, 'y')

    # face
    g.ell(cx - 1, cy + 1, 9, 10, 'S', y0=cy - 4, y1=cy + 10)
    g.rect(cx - 8, cy + 2, cx + 7, cy + 8, 'S')
    g.ell(cx - 1, cy + 8, 7, 3, 'S')
    for y in range(cy - 4, cy + 11):
        g.px(cx - 8, y, 's')

    # ear
    g.rect(cx - 8, cy + 2, cx - 7, cy + 5, 's')

    # sharper angled eyes (Vegeta glare)
    ey = cy - 1
    iris = 'T' if ssj else 'E'
    g.rect(cx - 4, ey, cx - 2, ey + 2, 'e')
    g.rect(cx - 3, ey, cx - 2, ey + 1, iris)
    g.rect(cx + 2, ey, cx + 5, ey + 2, 'e')
    g.rect(cx + 3, ey, cx + 5, ey + 1, iris)
    # aggressive brows angled down toward nose
    g.line((cx - 6, ey - 3), (cx - 1, ey - 1), 'K')
    g.line((cx + 6, ey - 2), (cx + 1, ey - 1), 'K')

    g.px(cx + 1, cy + 3, 's')
    g.px(cx + 2, cy + 3, 's')

    # smirk
    g.rect(cx, cy + 6, cx + 3, cy + 6, 'M')
    g.px(cx + 4, cy + 5, 'M')


def vegeta_armor(g, cx, cy):
    """White saiyan armour over a blue bodysuit."""
    # blue bodysuit torso base
    g.rect(cx - 8, cy - 7, cx + 7, cy + 11, 'B')
    for y in range(cy - 7, cy + 12):
        g.px(cx - 8, y, 'b')
        g.px(cx - 7, y, 'b')

    # --- white chest plate: one wide block with a V neckline ---
    g.rect(cx - 6, cy - 8, cx + 6, cy + 6, 'W')
    # scoop the neckline back to blue (V shape)
    for i in range(4):
        g.rect(cx - 3 + i, cy - 8 + i, cx + 2 - i, cy - 8 + i, 'B')
    # side panels stay blue
    for y in range(cy - 8, cy + 7):
        g.px(cx - 7, y, 'B')
        g.px(cx + 7, y, 'B')
    # pectoral split line
    g.rect(cx - 1, cy - 6, cx - 1, cy + 1, 'B')
    # ab segments
    for y in (cy + 3, cy + 6):
        g.rect(cx - 5, y, cx + 5, y, 'w')
    g.rect(cx - 1, cy + 2, cx - 1, cy + 6, 'w')
    # shade edges
    for y in range(cy - 8, cy + 7):
        g.px(cx - 6, y, 'w')
    g.rect(cx - 6, cy + 6, cx + 6, cy + 6, 'w')
    g.rect(cx - 6, cy - 8, cx - 6, cy + 6, 'w')
    # shoulder caps
    g.rect(cx - 9, cy - 7, cx - 7, cy - 2, 'W')
    g.rect(cx + 7, cy - 7, cx + 9, cy - 2, 'W')
    g.rect(cx - 9, cy - 2, cx - 7, cy - 2, 'w')
    g.rect(cx + 7, cy - 2, cx + 9, cy - 2, 'w')
    # belt
    g.rect(cx - 8, cy + 8, cx + 7, cy + 10, 'B')
    for x in range(cx - 7, cx + 7, 2):
        g.px(x, cy + 9, 'b')


def vegeta_glove(g, x, y):
    g.rect(x - 3, y - 3, x + 3, y + 2, 'W')
    g.rect(x - 3, y + 3, x + 3, y + 3, 'w')
    g.px(x + 2, y - 2, 'w')


def vegeta_boot(g, x, y):
    g.rect(x - 4, y - 4, x + 4, y + 1, 'W')
    g.rect(x - 5, y + 2, x + 5, y + 3, 'w')
    g.rect(x - 4, y - 4, x + 4, y - 4, 'W')


def draw_vegeta(pose='idle', ssj=False, frame=0):
    g = Grid()
    cx = 32
    head_cy = 23 if not ssj else 22
    torso_cy = 44

    if pose == 'idle':
        bob = frame
        hip_l, knee_l, foot_l = ((26, 62 + bob), (24, 74 + bob), (23, 84))
        hip_r, knee_r, foot_r = ((38, 62 + bob), (40, 74 + bob), (41, 84))
        sh_far, el_far, hd_far = ((24, 41 + bob), (19, 52 + bob), (21, 61 + bob))
        sh_near, el_near, hd_near = ((41, 41 + bob), (44, 52 + bob), (43, 61 + bob))
    elif pose == 'punch':
        hip_l, knee_l, foot_l = ((26, 62), (22, 74), (20, 84))
        hip_r, knee_r, foot_r = ((38, 62), (44, 73), (47, 84))
        sh_far, el_far, hd_far = ((24, 42), (22, 50), (24, 58))
        sh_near, el_near, hd_near = ((41, 40), (50, 39), (58, 38))
    elif pose == 'kick':
        hip_l, knee_l, foot_l = ((26, 62), (20, 72), (16, 82))
        hip_r, knee_r, foot_r = ((38, 62), (52, 62), (60, 61))
        sh_far, el_far, hd_far = ((24, 41), (20, 51), (22, 60))
        sh_near, el_near, hd_near = ((41, 41), (44, 50), (42, 58))
    elif pose == 'jump':
        hip_l, knee_l, foot_l = ((26, 60), (22, 68), (21, 76))
        hip_r, knee_r, foot_r = ((38, 60), (43, 68), (44, 76))
        sh_far, el_far, hd_far = ((24, 40), (17, 35), (14, 27))
        sh_near, el_near, hd_near = ((41, 40), (47, 34), (50, 26))
    elif pose == 'block':
        hip_l, knee_l, foot_l = ((26, 63), (22, 74), (20, 84))
        hip_r, knee_r, foot_r = ((38, 63), (43, 74), (46, 84))
        sh_far, el_far, hd_far = ((25, 42), (31, 40), (38, 38))
        sh_near, el_near, hd_near = ((40, 42), (46, 40), (52, 39))
    elif pose == 'charge':
        hip_l, knee_l, foot_l = ((27, 62), (22, 72), (20, 84))
        hip_r, knee_r, foot_r = ((37, 62), (42, 73), (44, 84))
        sh_far, el_far, hd_far = ((25, 42), (18, 46), (10, 50))
        sh_near, el_near, hd_near = ((40, 42), (48, 45), (56, 48))
    elif pose == 'galick':
        hip_l, knee_l, foot_l = ((26, 62), (21, 73), (18, 84))
        hip_r, knee_r, foot_r = ((38, 62), (45, 73), (49, 84))
        sh_far, el_far, hd_far = ((25, 41), (36, 39), (48, 40))
        sh_near, el_near, hd_near = ((40, 41), (50, 41), (60, 42))
    elif pose == 'hurt':
        hip_l, knee_l, foot_l = ((27, 63), (23, 75), (21, 85))
        hip_r, knee_r, foot_r = ((38, 63), (43, 75), (45, 85))
        sh_far, el_far, hd_far = ((24, 41), (16, 44), (10, 40))
        sh_near, el_near, hd_near = ((41, 41), (48, 38), (54, 32))
    else:
        hip_l, knee_l, foot_l = ((27, 62), (24, 74), (22, 85))
        hip_r, knee_r, foot_r = ((38, 62), (42, 74), (44, 85))
        sh_far, el_far, hd_far = ((24, 41), (17, 47), (14, 56))
        sh_near, el_near, hd_near = ((41, 41), (48, 47), (51, 56))

    if pose in ('hurt', 'ko'):
        torso_cy, head_cy = 48, 25

    # far limbs
    g.limb(sh_far, el_far, hd_far, 'B', 'b', t=7)
    vegeta_glove(g, hd_far[0], hd_far[1])
    g.limb(hip_l, knee_l, foot_l, 'B', 'b', t=9)
    vegeta_boot(g, foot_l[0], foot_l[1])

    # torso
    vegeta_armor(g, cx, torso_cy)

    # head
    vegeta_head(g, cx, head_cy, ssj=ssj, expr='idle')
    g.rect(cx - 3, head_cy + 8, cx + 2, torso_cy - 12, 's')

    # near limbs
    g.limb(hip_r, knee_r, foot_r, 'B', 'b', t=9)
    vegeta_boot(g, foot_r[0], foot_r[1])
    g.limb(sh_near, el_near, hd_near, 'B', 'b', t=7)
    vegeta_glove(g, hd_near[0], hd_near[1])

    g.outline()
    return g

if __name__ == '__main__':
    os.makedirs('preview', exist_ok=True)
    draw_goku('idle').image(6, (38, 44, 66)).save('preview/goku_idle.png')
    draw_vegeta('idle').image(6, (38, 44, 66)).save('preview/vegeta_idle.png')
    print('ok')
