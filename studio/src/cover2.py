"""Flat-vector cover in the language of the channels that actually get views here:
cream background, thick black outlines, one familiar object + one strange action,
display Arabic (Lalezar). Everything drawn in code, no assets.
    python3 src/cover2.py out/covers2
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont
from engine import ar, ar_for

W, H = 1280, 720
CREAM = (247, 242, 231)
INK = (17, 17, 20)
BLUE = (56, 132, 216)
GREEN = (86, 178, 106)
ORANGE = (245, 130, 32)
YELLOW = (255, 205, 45)
RED = (228, 72, 62)

def F(size, name="Lalezar-Regular"):
    f = ImageFont.truetype(f"fonts/{name}.ttf", size)
    if "[" in name:
        try: f.set_variation_by_axes([800])
        except Exception: pass
    return f

def out(d, fn, w=9, fill=INK):
    fn(d, w, fill)

def star_for(cx, cy, r1, r2, n=8, rot=0.0):
    pts = []
    for i in range(n * 2):
        r = r1 if i % 2 == 0 else r2
        a = rot + i * math.pi / n
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return pts

def globe(d, cx, cy, r):
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BLUE, outline=INK, width=9)
    random.seed(7)
    for _ in range(7):
        a = random.uniform(0, 6.28); rr = random.uniform(0.15, 0.62) * r
        gx, gy = cx + math.cos(a) * rr, cy + math.sin(a) * rr * 0.8
        gw, gh = random.uniform(0.22, 0.42) * r, random.uniform(0.16, 0.3) * r
        d.ellipse([gx - gw, gy - gh, gx + gw, gy + gh], fill=GREEN, outline=INK, width=5)
    # socket on top
    sx, sy = cx + r * 0.10, cy - r - 6
    d.rounded_rectangle([sx - 46, sy - 26, sx + 46, sy + 26], radius=12, fill=(38, 44, 52), outline=INK, width=8)
    for k in (-18, 18):
        d.line([(sx + k, sy - 26), (sx + k, sy - 54)], fill=INK, width=11)

def plug(d, cx, cy, ang=-0.42):
    """Big two-prong plug, rotated, with a cable running off to the right."""
    ca, sa = math.cos(ang), math.sin(ang)
    def T(x, y):
        return (cx + x * ca - y * sa, cy + x * sa + y * ca)
    body = [T(-70, -58), T(70, -58), T(70, 58), T(-70, 58)]
    d.polygon(body, fill=ORANGE, outline=INK, width=9)
    for k in (-30, 30):
        d.line([T(-70, k), T(-128, k)], fill=INK, width=15)
    d.polygon([T(70, -20), T(104, -12), T(104, 12), T(70, 20)], fill=(60, 66, 74), outline=INK, width=7)
    # cable
    p0 = T(104, 0)
    pts = [p0]
    for t in range(1, 26):
        u = t / 25
        pts.append((p0[0] + 250 * u, p0[1] - 60 * math.sin(u * 3.4) + 40 * u * u))
    d.line(pts, fill=INK, width=20, joint="curve")

def halftone(d, step=26, r=2):
    for y in range(0, H, step):
        for x in range(0, W, step):
            if (x // step + y // step) % 2 == 0:
                d.ellipse([x, y, x + r, y + r], fill=(226, 218, 203))

def badge(d, text="DEEP SIGNAL · الحلقة ٠١"):
    f = F(30)
    w = d.textlength(ar_for(text, "Lalezar-Regular"), font=f)
    d.rounded_rectangle([30, 26, 30 + w + 40, 78], radius=26, fill=INK)
    d.text((30 + w + 20, 52), ar_for(text, "Lalezar-Regular"), font=f, fill=CREAM, anchor="rm")

def headline(d, lines, y0, size=118, lead=None, accent=None):
    f = F(size)
    lead = lead or int(size * 1.02)
    for i, line in enumerate(lines):
        y = y0 + i * lead
        tw = d.textlength(ar_for(line, "Lalezar-Regular"), font=f)
        if accent is not None and i == accent:
            d.rounded_rectangle([W / 2 - tw / 2 - 26, y - size * 0.66, W / 2 + tw / 2 + 26, y + size * 0.34],
                                radius=14, fill=YELLOW, outline=INK, width=6)
        d.text((W / 2, y), ar_for(line, "Lalezar-Regular"), font=f, fill=INK, anchor="mm")

def cover_plug():
    img = Image.new("RGB", (W, H), CREAM)
    d = ImageDraw.Draw(img)
    halftone(d)
    badge(d)
    globe(d, 300, 340, 168)
    d.ellipse([300 - 30, 340 - 30, 300 + 30, 340 + 30], fill=(255, 255, 255, 60))
    plug(d, 720, 250)
    for (sx, sy, rr) in [(470, 150, 46), (508, 300, 26), (440, 236, 18)]:
        d.polygon(star_for(sx, sy, rr, rr * 0.34, 8, 0.3), fill=YELLOW, outline=INK, width=5)
    headline(d, ["مين يطفّي", "الإنترنت؟"], 522, 100, 106, accent=1)
    return img

def cover_number():
    img = Image.new("RGB", (W, H), (255, 205, 45))
    d = ImageDraw.Draw(img)
    for y in range(0, H, 22):
        for x in range(0, W, 22):
            d.ellipse([x, y, x + 3, y + 3], fill=(232, 180, 30))
    badge(d)
    big = F(330)
    d.text((W / 2, 300), ar_for("٩٩٪", "Lalezar-Regular"), font=big, fill=INK, anchor="mm")
    d.text((W / 2, 470), ar_for("من الإنترنت", "Lalezar-Regular"), font=F(96), fill=INK, anchor="mm")
    d.text((W / 2, 570), ar_for("تحت البحر", "Lalezar-Regular"), font=F(96), fill=(228, 72, 62), anchor="mm")
    d.line([(140, 640), (1140, 640)], fill=INK, width=8)
    return img


# ── v3: the card grid (the format عقل وشماغ used for 1.1M) ───────────────
def _ship(d, x, y, s):
    d.polygon([(x, y + s * .62), (x + s, y + s * .62), (x + s * .82, y + s * .86), (x + s * .18, y + s * .86)], fill=RED, outline=INK, width=5)
    d.rectangle([x + s * .30, y + s * .34, x + s * .52, y + s * .62], fill=(220, 220, 225), outline=INK, width=4)
    d.line([(x + s * .62, y + s * .18), (x + s * .62, y + s * .62)], fill=INK, width=5)

def _tower(d, x, y, s):
    d.polygon([(x + s * .5, y + s * .12), (x + s * .74, y + s * .86), (x + s * .26, y + s * .86)], fill=None, outline=INK, width=5)
    for k in (0.34, 0.56, 0.74):
        d.line([(x + s * (0.5 - 0.24 * k), y + s * (.12 + .74 * k)), (x + s * (0.5 + 0.24 * k), y + s * (.12 + .74 * k))], fill=INK, width=4)
    d.ellipse([x + s * .44, y + s * .02, x + s * .56, y + s * .14], fill=ORANGE, outline=INK, width=4)

def _cable(d, x, y, s):
    pts = [(x + s * .06, y + s * .70)]
    for t in range(1, 20):
        u = t / 19
        pts.append((x + s * (.06 + .88 * u), y + s * (.70 - .30 * math.sin(u * 3.6))))
    d.line(pts, fill=BLUE, width=9)
    d.line(pts, fill=INK, width=3)
    d.line([(x + s * .50, y + s * .34), (x + s * .50, y + s * .68)], fill=RED, width=7)

def _dish(d, x, y, s):
    d.rectangle([x + s * .18, y + s * .50, x + s * .82, y + s * .86], fill=(210, 212, 216), outline=INK, width=5)
    d.arc([x + s * .30, y + s * .10, x + s * .90, y + s * .55], 200, 340, fill=INK, width=6)
    d.ellipse([x + s * .56, y + s * .17, x + s * .66, y + s * .27], fill=ORANGE, outline=INK, width=3)

def _server(d, x, y, s):
    for i in range(3):
        d.rounded_rectangle([x + s * .18, y + s * (.20 + i * .22), x + s * .82, y + s * (.38 + i * .22)], radius=5,
                            fill=(225, 228, 232), outline=INK, width=4)
        d.ellipse([x + s * .24, y + s * (.26 + i * .22), x + s * .32, y + s * (.33 + i * .22)], fill=GREEN)

def _sat(d, x, y, s):
    d.rectangle([x + s * .40, y + s * .38, x + s * .60, y + s * .66], fill=(230, 230, 235), outline=INK, width=5)
    d.rectangle([x + s * .10, y + s * .42, x + s * .36, y + s * .62], fill=BLUE, outline=INK, width=4)
    d.rectangle([x + s * .64, y + s * .42, x + s * .90, y + s * .62], fill=BLUE, outline=INK, width=4)
    d.arc([x + s * .34, y + s * .10, x + s * .66, y + s * .34], 200, 340, fill=INK, width=4)

def _gov(d, x, y, s):
    d.polygon([(x + s * .5, y + s * .14), (x + s * .88, y + s * .36), (x + s * .12, y + s * .36)], fill=YELLOW, outline=INK, width=5)
    for k in (0.24, 0.42, 0.60, 0.78):
        d.rectangle([x + s * k, y + s * .40, x + s * (k + .10), y + s * .78], fill=(228, 228, 232), outline=INK, width=4)
    d.rectangle([x + s * .10, y + s * .80, x + s * .90, y + s * .88], fill=INK)

def _bolt(d, x, y, s):
    d.polygon([(x + s * .56, y + s * .10), (x + s * .28, y + s * .54), (x + s * .46, y + s * .54),
               (x + s * .40, y + s * .90), (x + s * .72, y + s * .44), (x + s * .52, y + s * .44)],
              fill=YELLOW, outline=INK, width=5)

def _router(d, x, y, s):
    d.rounded_rectangle([x + s * .18, y + s * .52, x + s * .82, y + s * .84], radius=8, fill=(226, 228, 232), outline=INK, width=5)
    for k in (.30, .50, .70):
        d.line([(x + s * k, y + s * .52), (x + s * k, y + s * .22)], fill=INK, width=5)
    d.ellipse([x + s * .26, y + s * .64, x + s * .34, y + s * .72], fill=GREEN)

def _sign(d, x, y, s):
    d.line([(x + s * .5, y + s * .40), (x + s * .5, y + s * .90)], fill=INK, width=7)
    d.rounded_rectangle([x + s * .12, y + s * .18, x + s * .88, y + s * .46], radius=6, fill=CYAN_TINT, outline=INK, width=5)

def _shield(d, x, y, s):
    d.polygon([(x + s * .5, y + s * .12), (x + s * .82, y + s * .28), (x + s * .74, y + s * .66),
               (x + s * .5, y + s * .88), (x + s * .26, y + s * .66), (x + s * .18, y + s * .28)],
              fill=GREEN, outline=INK, width=5)

def _human(d, x, y, s):
    d.ellipse([x + s * .34, y + s * .14, x + s * .66, y + s * .46], fill=(240, 200, 160), outline=INK, width=5)
    d.pieslice([x + s * .20, y + s * .50, x + s * .80, y + s * 1.05], 180, 360, fill=BLUE, outline=INK, width=5)

CYAN_TINT = (127, 227, 255)

GRID = [("سفينة", _ship, RED), ("برج", _tower, (250, 214, 120)), ("كابل", _cable, (200, 226, 244)),
        ("محطة", _dish, (226, 230, 234)), ("خادم", _server, (214, 236, 214)), ("قمر", _sat, (208, 220, 244)),
        ("حكومة", _gov, (248, 226, 168)), ("كهرباء", _bolt, (252, 236, 200)), ("راوتر", _router, (224, 232, 238)),
        ("نطاق", _sign, (214, 234, 246)), ("حماية", _shield, (206, 232, 208)), ("بشر", _human, (246, 214, 208))]

def cover_grid():
    img = Image.new("RGB", (W, H), CREAM)
    d = ImageDraw.Draw(img)
    halftone(d)
    f = F(112)
    d.text((W / 2, 86), ar_for("١٢ نقطة قطع", "Lalezar-Regular"), font=f, fill=INK, anchor="mm")
    cols, rows = 4, 3
    cw, chh = 268, 148
    x0 = (W - cols * cw - (cols - 1) * 14) / 2
    y0 = 168
    for i, (label, fn, tint) in enumerate(GRID):
        r, c = divmod(i, cols)
        x = x0 + (cols - 1 - c) * (cw + 14)
        y = y0 + r * (chh + 30)
        d.rounded_rectangle([x, y, x + cw, y + chh], radius=10, fill=tint, outline=INK, width=6)
        fn(d, x + 34, y + 12, 96)
        lf = F(38)
        tw = d.textlength(ar_for(label, "Lalezar-Regular"), font=lf)
        d.rounded_rectangle([x + cw / 2 - tw / 2 - 12, y + chh - 46, x + cw / 2 + tw / 2 + 12, y + chh - 4],
                            radius=8, fill=CREAM, outline=INK, width=4)
        d.text((x + cw / 2, y + chh - 25), ar_for(label, "Lalezar-Regular"), font=lf, fill=INK, anchor="mm")
    return img

def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else "out/covers2"
    os.makedirs(out_dir, exist_ok=True)
    made = [("v1_plug.png", cover_plug()), ("v2_99.png", cover_number()), ("v3_grid.png", cover_grid())]
    for n, im in made:
        im.save(os.path.join(out_dir, n))
    sw, sh, sm = 600, 338, (210, 118)
    sheet = Image.new("RGB", (3 * sw + 4 * 16, sh + 16 + sm[1] + 70), (18, 18, 20))
    d = ImageDraw.Draw(sheet)
    for i, (n, im) in enumerate(made):
        x = 16 + i * (sw + 16)
        sheet.paste(im.resize((sw, sh), Image.LANCZOS), (x, 16))
        sheet.paste(im.resize(sm, Image.LANCZOS), (x, 16 + sh + 34))
        d.text((x + sm[0] + 14, 16 + sh + 48), n, font=F(26), fill=(230, 230, 230))
    sheet.save(os.path.join(out_dir, "sheet.png"))
    print(f"{out_dir}/sheet.png")

if __name__ == "__main__":
    main()
