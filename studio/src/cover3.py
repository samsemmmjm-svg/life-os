import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont
from engine import ar_for

INK=(14,16,22); BG=(26,31,44); CREAM=(247,242,231); AMBER=(245,130,32)
WHITE=(255,255,255); RED=(214,58,58); BLUE=(88,166,255)
def F(s): return ImageFont.truetype("fonts/Lalezar-Regular.ttf", s)

def ico_fish(d,cx,cy,r,w):
    d.ellipse([cx-r*0.62,cy-r*0.34,cx+r*0.42,cy+r*0.40], fill=(255,150,40), outline=INK, width=w)
    d.polygon([(cx+r*0.40,cy),(cx+r*0.85,cy-r*0.36),(cx+r*0.85,cy+r*0.36)], fill=(255,120,26), outline=INK, width=w)
    d.ellipse([cx-r*0.40,cy-r*0.10,cx-r*0.28,cy+r*0.04], fill=INK)
    d.arc([cx-r*0.30,cy-r*0.55,cx+r*0.10,cy-r*0.10], 200, 340, fill=INK, width=w)
def ico_carrot(d,cx,cy,r,w):
    d.polygon([(cx-r*0.05,cy-r*0.35),(cx+r*0.30,cy-r*0.20),(cx+r*0.10,cy+r*0.60),(cx-r*0.20,cy+r*0.55)], fill=(255,140,30), outline=INK, width=w)
    for k in (-1,0,1):
        d.line([(cx-r*0.05+k*r*0.12, cy-r*0.34),(cx-r*0.10+k*r*0.25, cy-r*0.70)], fill=(60,150,70), width=w+3)
def ico_bat(d,cx,cy,r,w):
    for k in (-1,1):
        d.polygon([(cx+k*r*0.14,cy-r*0.30),(cx+k*r*0.95,cy-r*0.44),(cx+k*r*0.66,cy+r*0.06),
                   (cx+k*r*0.98,cy+r*0.30),(cx+k*r*0.50,cy+r*0.24),(cx+k*r*0.30,cy+r*0.46)],
                  fill=(120,84,200), outline=INK, width=w)
    d.ellipse([cx-r*0.26,cy-r*0.34,cx+r*0.26,cy+r*0.46], fill=(140,104,220), outline=INK, width=w)
    for k in (-1,1):
        d.polygon([(cx+k*r*0.12,cy-r*0.30),(cx+k*r*0.24,cy-r*0.62),(cx+k*r*0.30,cy-r*0.24)], fill=(140,104,220), outline=INK, width=w)
        d.ellipse([cx+k*r*0.14-r*0.07,cy-r*0.16,cx+k*r*0.14+r*0.07,cy-r*0.02], fill=CREAM)
def ico_helmet(d,cx,cy,r,w):
    d.pieslice([cx-r*0.60,cy-r*0.55,cx+r*0.60,cy+r*0.45], 180, 360, fill=(170,180,196), outline=INK, width=w)
    d.rectangle([cx-r*0.60,cy-r*0.05,cx+r*0.60,cy+r*0.12], fill=(150,160,178), outline=INK, width=w)
    for k in (-1,1):
        d.polygon([(cx+k*r*0.55,cy-r*0.28),(cx+k*r*1.00,cy-r*0.62),(cx+k*r*0.72,cy+r*0.02)], fill=CREAM, outline=INK, width=w)
    d.polygon([(cx-r*0.07,cy-r*0.42),(cx+r*0.07,cy-r*0.42),(cx+r*0.05,cy+r*0.08),(cx-r*0.05,cy+r*0.08)], fill=(200,206,218), outline=INK, width=w)
def ico_hat(d,cx,cy,r,w):
    d.polygon([(cx-r*0.88,cy+r*0.16),(cx-r*0.10,cy-r*0.50),(cx+r*0.88,cy+r*0.16),(cx,cy+r*0.02)], fill=(30,32,42), outline=INK, width=w)
    d.polygon([(cx-r*0.88,cy+r*0.16),(cx+r*0.88,cy+r*0.16),(cx+r*0.80,cy+r*0.36),(cx-r*0.80,cy+r*0.36)], fill=(48,52,66), outline=INK, width=w)
    d.ellipse([cx-r*0.10,cy+r*0.10,cx+r*0.10,cy+r*0.30], fill=AMBER, outline=INK, width=w)
def ico_bolt(d,cx,cy,r,w):
    d.polygon([(cx+r*0.10,cy-r*0.72),(cx-r*0.42,cy+r*0.05),(cx-r*0.02,cy+r*0.05),(cx-r*0.14,cy+r*0.74),(cx+r*0.44,cy-r*0.10),(cx+r*0.04,cy-r*0.10)],
              fill=(255,214,60), outline=INK, width=w)
def ico_wall(d,cx,cy,r,w):
    d.rectangle([cx-r*0.78,cy-r*0.28,cx+r*0.78,cy+r*0.55], fill=(206,168,120), outline=INK, width=w)
    for k in (-0.52,0,0.52):
        d.rectangle([cx+k*r*0.78-r*0.24,cy-r*0.62,cx+k*r*0.78+r*0.24,cy-r*0.26], fill=(206,168,120), outline=INK, width=w)
    for k in (-0.36,0.36):
        d.line([(cx+r*0.78*k,cy-r*0.26),(cx+r*0.78*k,cy+r*0.55)], fill=INK, width=w)
    d.line([(cx-r*0.78,cy+r*0.12),(cx+r*0.78,cy+r*0.10)], fill=INK, width=w)
def ico_eye(d,cx,cy,r,w):
    d.ellipse([cx-r*0.72,cy-r*0.40,cx+r*0.72,cy+r*0.40], fill=WHITE, outline=INK, width=w)
    d.ellipse([cx-r*0.24,cy-r*0.24,cx+r*0.24,cy+r*0.24], fill=BLUE, outline=INK, width=w)
    d.ellipse([cx-r*0.10,cy-r*0.10,cx+r*0.10,cy+r*0.10], fill=INK)
    d.ellipse([cx-r*0.12,cy-r*0.18,cx-r*0.02,cy-r*0.08], fill=WHITE)

ITEMS=[("ذاكرة السمكة",ico_fish),("الجزرة والنظر",ico_carrot),("الخفاش الأعمى",ico_bat),
       ("خوذة الفايكينغ",ico_helmet),("البرق مرتين",ico_bolt),("سور الصين",ico_wall),
       ("عين الحسد",ico_eye),("الخفاش الأعمى",ico_bat)]
ITEMS=ITEMS[:8]
ITEMS[7]=("نابليون القصير",ico_hat)

def cover(path, title="خرافات خاطئة", sub="ثمانية أشياء يعلّمونها لك وهي غلط"):
    W,H=1280,720
    img=Image.new("RGB",(W,H),BG); d=ImageDraw.Draw(img)
    for y in range(0,H,18):
        for x in range(0,W,18):
            if (x//18+y//18)%2==0: d.ellipse([x,y,x+2,y+2], fill=(34,40,56))
    d.rectangle([0,0,W,10], fill=AMBER)
    d.text((W//2,58), ar_for(title), font=F(96), fill=WHITE, anchor="mt", stroke_width=9, stroke_fill=INK)
    d.text((W//2,168), ar_for(sub), font=F(34), fill=(196,186,168), anchor="mt")
    cols=[168,480,792,1104]; rows=[300,536]; R=76
    for i,(label,fn) in enumerate(ITEMS):
        cx=cols[i%4]; cy=rows[i//4]
        d.ellipse([cx-R,cy-R,cx+R,cy+R], fill=CREAM, outline=INK, width=6)
        fn(d,cx,cy,R*0.94,5)
        d.text((cx,cy+R+34), ar_for(label), font=F(30), fill=WHITE, anchor="mt")
    img.save(path); print(path)

if __name__=="__main__":
    cover(sys.argv[1] if len(sys.argv)>1 else "out/cover3.png")
