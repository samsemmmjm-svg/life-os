"""Channel mascot concepts — flat vector, thick outlines, redrawable in code.
    python3 src/mascot.py out/mascot_sheet.png
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont
from engine import ar, ar_for

CREAM, INK = (247, 242, 231), (17, 17, 20)
FUR, FUR_D = (246, 231, 210), (226, 205, 178)
AMBER, CYAN, WHITE = (245, 130, 32), (127, 227, 255), (255, 255, 255)

def F(size):
    return ImageFont.truetype("fonts/Lalezar-Regular.ttf", size)

def fox(d, cx, cy, s, mood="idle"):
    """Desert fennec: huge ears, amber scarf. Reads at 100px because of the ears."""
    ear = [(cx - s * 0.52, cy - s * 0.22), (cx - s * 0.30, cy - s * 1.12), (cx - s * 0.02, cy - s * 0.34)]
    d.polygon(ear, fill=FUR, outline=INK, width=max(4, int(s * 0.05)))
    d.polygon([(cx + s * 0.02, cy - s * 0.34), (cx + s * 0.30, cy - s * 1.12), (cx + s * 0.52, cy - s * 0.22)],
              fill=FUR, outline=INK, width=max(4, int(s * 0.05)))
    d.polygon([(cx - s * 0.40, cy - s * 0.36), (cx - s * 0.31, cy - s * 0.92), (cx - s * 0.16, cy - s * 0.38)], fill=(252, 214, 190))
    d.polygon([(cx + s * 0.16, cy - s * 0.38), (cx + s * 0.31, cy - s * 0.92), (cx + s * 0.40, cy - s * 0.36)], fill=(252, 214, 190))
    d.ellipse([cx - s * 0.56, cy - s * 0.34, cx + s * 0.56, cy + s * 0.62], fill=FUR, outline=INK, width=max(4, int(s * 0.05)))
    # muzzle
    d.ellipse([cx - s * 0.26, cy + s * 0.14, cx + s * 0.26, cy + s * 0.60], fill=(255, 250, 242), outline=INK, width=max(3, int(s * 0.035)))
    d.polygon([(cx - s * 0.08, cy + s * 0.22), (cx + s * 0.08, cy + s * 0.22), (cx, cy + s * 0.33)], fill=INK)
    if mood == "idle":
        for k in (-1, 1):
            d.ellipse([cx + k * s * 0.26 - s * 0.07, cy - s * 0.12, cx + k * s * 0.26 + s * 0.07, cy + s * 0.06], fill=INK)
    elif mood == "shock":
        for k in (-1, 1):
            d.ellipse([cx + k * s * 0.26 - s * 0.13, cy - s * 0.20, cx + k * s * 0.26 + s * 0.13, cy + s * 0.10], fill=WHITE, outline=INK, width=max(3, int(s * 0.03)))
            d.ellipse([cx + k * s * 0.26 - s * 0.05, cy - s * 0.08, cx + k * s * 0.26 + s * 0.05, cy + s * 0.02], fill=INK)
        d.ellipse([cx - s * 0.10, cy + s * 0.38, cx + s * 0.10, cy + s * 0.56], fill=INK)
    else:  # hmm
        d.arc([cx - s * 0.36, cy - s * 0.16, cx - s * 0.16, cy + s * 0.04], 200, 340, fill=INK, width=max(4, int(s * 0.045)))
        d.ellipse([cx + s * 0.19, cy - s * 0.10, cx + s * 0.33, cy + s * 0.04], fill=INK)
    d.arc([cx - s * 0.05, cy + s * 0.40, cx + s * 0.05, cy + s * 0.50], 20, 160, fill=INK, width=max(3, int(s * 0.03)))
    # scarf
    d.rounded_rectangle([cx - s * 0.44, cy + s * 0.56, cx + s * 0.44, cy + s * 0.74], radius=s * 0.09, fill=AMBER, outline=INK, width=max(4, int(s * 0.045)))
    d.polygon([(cx + s * 0.10, cy + s * 0.72), (cx + s * 0.44, cy + s * 0.80), (cx + s * 0.30, cy + s * 1.04), (cx + s * 0.04, cy + s * 0.92)],
              fill=AMBER, outline=INK, width=max(3, int(s * 0.04)))

def bot(d, cx, cy, s, mood="idle"):
    """Signal bot: antenna head, screen eyes — matches a channel called DEEP SIGNAL."""
    d.line([(cx, cy - s * 0.62), (cx, cy - s * 0.98)], fill=INK, width=max(5, int(s * 0.06)))
    d.ellipse([cx - s * 0.10, cy - s * 1.10, cx + s * 0.10, cy - s * 0.90], fill=AMBER, outline=INK, width=max(3, int(s * 0.04)))
    for k, r in ((1, 0.30), (2, 0.44)):
        d.arc([cx - s * r, cy - s * (0.98 + r * 0.55), cx + s * r, cy - s * (0.98 - r * 0.45)], 200, 340, fill=CYAN, width=max(3, int(s * 0.03)))
    d.rounded_rectangle([cx - s * 0.56, cy - s * 0.64, cx + s * 0.56, cy + s * 0.20], radius=s * 0.16,
                        fill=(238, 242, 246), outline=INK, width=max(4, int(s * 0.05)))
    if mood == "shock":
        eyes = [(-0.24, 0.16), (0.24, 0.16)]
    elif mood == "hmm":
        eyes = [(-0.24, 0.09), (0.24, 0.13)]
    else:
        eyes = [(-0.24, 0.12), (0.24, 0.12)]
    for ex, eh in eyes:
        d.rounded_rectangle([cx + s * (ex - 0.11), cy - s * 0.34, cx + s * (ex + 0.11), cy - s * 0.34 + s * eh * 2],
                            radius=s * 0.05, fill=INK)
    d.rounded_rectangle([cx - s * 0.34, cy + s * 0.30, cx + s * 0.34, cy + s * 0.92], radius=s * 0.10,
                        fill=(226, 232, 238), outline=INK, width=max(4, int(s * 0.05)))
    d.ellipse([cx - s * 0.12, cy + s * 0.46, cx + s * 0.12, cy + s * 0.70], fill=CYAN, outline=INK, width=max(3, int(s * 0.035)))
    for k in (-1, 1):
        d.line([(cx + k * s * 0.34, cy + s * 0.40), (cx + k * s * 0.54, cy + s * 0.62)], fill=INK, width=max(4, int(s * 0.05)))

def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "out/mascot_sheet.png"
    W, H = 1700, 1000
    img = Image.new("RGB", (W, H), CREAM)
    d = ImageDraw.Draw(img)
    for y in range(0, H, 24):
        for x in range(0, W, 24):
            if (x // 24 + y // 24) % 2 == 0:
                d.ellipse([x, y, x + 3, y + 3], fill=(231, 223, 206))
    d.text((W - 60, 70), ar_for("مين يكون وجه القناة؟"), font=F(76), fill=INK, anchor="rm")
    d.text((W - 60, 130), ar_for("ثلاث حالات لكل شخصية · ثم مقاس الجوال"), font=F(34), fill=(110, 96, 76), anchor="rm")
    cols = [("الفنك", fox, 300), ("بوت الإشارة", bot, 1080)]
    for name, fn, x in cols:
        for i, mood in enumerate(["idle", "hmm", "shock"]):
            fn(d, x, 400 + (i % 1) * 0, 120)  # placeholder to keep signature simple
    # lay out properly: 3 moods per character in a row
    for name, fn, x0 in cols:
        for i, mood in enumerate(["idle", "hmm", "shock"]):
            fn(d, x0 + i * 150, 380, 118, mood)
            d.text((x0 + i * 150, 560), ar_for(["عادي", "يفكّر", "منصدم"][i]), font=F(30), fill=(110, 96, 76), anchor="mm")
        d.text((x0 + 150, 640), ar_for(name), font=F(56), fill=INK, anchor="mm")
        # phone-size test
        small = Image.new("RGB", (150, 150), CREAM)
        sd = ImageDraw.Draw(small)
        fn(sd, 75, 84, 52, "idle")
        img.paste(small.resize((96, 96), Image.LANCZOS), (x0 + 102, 690))
        d.text((x0 + 150, 800), ar_for("٩٦ بكسل"), font=F(26), fill=(140, 120, 96), anchor="mm")
    d.text((W - 60, 900), ar_for("القاعدة: أربعة ألوان فقط · خطوط سودا · يُقرأ على ٩٦ بكسل"), font=F(32), fill=(110, 96, 76), anchor="rm")
    img.save(out)
    print(out)

if __name__ == "__main__":
    main()
