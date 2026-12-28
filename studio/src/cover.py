"""Cover (thumbnail) concepts — 1280x720, must survive being shown at 210px wide.
Run: python3 src/cover.py out/covers
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from engine import ar, BG0, BG1, INK, DIM, AMBER, CYAN

W, H = 1280, 720

def bg(glow=(0.55, 0.45), strength=1.0):
    img = Image.new("RGB", (W, H), BG0)
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = (y / H) ** 1.3
        d.line([(0, y), (W, y)], fill=tuple(int(BG0[i] * (1 - t) + BG1[i] * t) for i in range(3)))
    g = Image.new("RGB", (W, H), (0, 0, 0))
    gd = ImageDraw.Draw(g)
    cx, cy = W * glow[0], H * glow[1]
    for r in range(520, 0, -8):
        a = (1 - r / 520) ** 2 * strength
        gd.ellipse([cx - r * 1.5, cy - r, cx + r * 1.5, cy + r],
                   fill=(int(26 * a), int(52 * a), int(68 * a)))
    g = g.filter(ImageFilter.GaussianBlur(60))
    return Image.blend(img, Image.blend(img, g, 1.0), 1.0)

def f(size, wght=800, name="NotoKufi"):
    ft = ImageFont.truetype(f"fonts/{name}.ttf", size)
    try:
        axes = ft.get_variation_axes()
        ft.set_variation_by_axes([wght] + [ax["default"] for ax in axes[1:]])
    except Exception:
        pass
    return ft

def txt(d, xy, s, ft, fill, anchor="mm", alpha=255):
    d.text(xy, ar(s), font=ft, fill=fill + (alpha,) if len(fill) == 3 else fill, anchor=anchor)

def kicker(d, s="DEEP SIGNAL"):
    txt(d, (56, 46), s, f(28, 700), (150, 178, 198), anchor="la")

# Layout rule for every concept: three bands, never overlap —
#   top 40..190 / graphic 190..520 / text 520..690 / badge corner kept empty.

# ── concept 1: the switch ────────────────────────────────────────────────
def c_switch():
    img = bg((0.5, 0.40))
    d = ImageDraw.Draw(img, "RGBA")
    kicker(d)
    txt(d, (W / 2, 120), "الإنترنت", f(78, 800), (255, 122, 47))
    tw, th = 600, 236
    x0, y0 = (W - tw) / 2, 210
    for k in range(5):
        d.rounded_rectangle([x0 - 8 - k * 5, y0 - 8 - k * 5, x0 + tw + 8 + k * 5, y0 + th + 8 + k * 5],
                            radius=(th + 16 + k * 10) / 2, outline=(255, 122, 47, 12))
    d.rounded_rectangle([x0, y0, x0 + tw, y0 + th], radius=th / 2, fill=(14, 21, 29, 255),
                        outline=(255, 122, 47, 245), width=7)
    kr = th / 2 - 22
    cx, cy = x0 + th / 2 + 10, y0 + th / 2
    d.ellipse([cx - kr, cy - kr, cx + kr, cy + kr], fill=(255, 122, 47, 255))
    d.ellipse([cx - kr * 0.42, cy - kr * 0.42, cx + kr * 0.42, cy + kr * 0.42], fill=(20, 28, 36, 255))
    txt(d, (x0 + tw - 74, cy), "I", f(76, 800), (116, 140, 160))
    txt(d, (W / 2, 600), "مين يطفّيه؟", f(132, 860), INK)
    return img

# ── concept 2: 99% ───────────────────────────────────────────────────────
def c_99():
    img = bg((0.5, 0.46))
    d = ImageDraw.Draw(img, "RGBA")
    kicker(d)
    txt(d, (W / 2, 108), "من الإنترنت", f(62, 800), (150, 178, 198))
    txt(d, (W / 2 + 40, 300), "٩٩٪", f(430, 900), INK)
    txt(d, (W / 2, 600), "تحت البحر", f(122, 860), (255, 122, 47))
    return img

# ── concept 3: twelve, side by side ──────────────────────────────────────
def c_12():
    img = bg((0.24, 0.5))
    d = ImageDraw.Draw(img, "RGBA")
    kicker(d)
    txt(d, (300, 300), "١٢", f(470, 900), (255, 122, 47))
    d.line([(556, 190), (556, 470)], fill=(58, 78, 96, 255), width=3)
    txt(d, (600, 250), "نقطة قطع", f(104, 860), INK, anchor="la")
    txt(d, (600, 420), "من السفينة… إلى الحكومة", f(42, 700), (150, 178, 198), anchor="la")
    txt(d, (600, 560), "١٢ حلقة قصيرة داخل حلقة", f(34, 600), (90, 114, 132), anchor="la")
    return img

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "out/covers"
    os.makedirs(out, exist_ok=True)
    made = [("c1_switch.png", c_switch()), ("c2_99.png", c_99()), ("c3_12.png", c_12())]
    for name, im in made:
        im.save(os.path.join(out, name))
    # comparison sheet + phone-size strip
    sw, sh = 600, 338
    sm = (210, 118)
    sheet = Image.new("RGB", (3 * sw + 4 * 16, sh + 16 + sm[1] + 60), (10, 12, 16))
    d = ImageDraw.Draw(sheet)
    lbl = f(22, 700)
    for i, (name, im) in enumerate(made):
        x = 16 + i * (sw + 16)
        sheet.paste(im.resize((sw, sh), Image.LANCZOS), (x, 16))
        d.rectangle([x, 16, x + sw - 1, 15 + sh], outline=(44, 60, 76))
        tiny = im.resize(sm, Image.LANCZOS)
        sheet.paste(tiny, (x, 16 + sh + 34))
        d.rectangle([x, 16 + sh + 34, x + sm[0], 16 + sh + 33 + sm[1]], outline=(44, 60, 76))
        d.text((x + sm[0] + 14, 16 + sh + 44), name.split("_")[0], font=lbl, fill=(150, 180, 200))
        d.text((x + sm[0] + 14, 16 + sh + 76), "بمقاس الجوال", font=lbl, fill=(90, 112, 130))
    sheet.save(os.path.join(out, "sheet.png"))
    print(f"{out}/sheet.png  +  3 covers at {W}x{H}")

if __name__ == "__main__":
    main()
