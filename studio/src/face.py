import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont
from engine import ar_for
CREAM, INK = (247,242,231), (17,17,20)
FUR, AMBER, WHITE = (246,231,210), (245,130,32), (255,255,255)

def F(s): return ImageFont.truetype("fonts/Lalezar-Regular.ttf", s)

def fox(d, cx, cy, s, face, mood="idle"):
    w = max(3, int(s*0.055))
    d.polygon([(cx-s*0.52,cy-s*0.22),(cx-s*0.30,cy-s*1.12),(cx-s*0.02,cy-s*0.34)], fill=FUR, outline=INK, width=w)
    d.polygon([(cx+s*0.02,cy-s*0.34),(cx+s*0.30,cy-s*1.12),(cx+s*0.52,cy-s*0.22)], fill=FUR, outline=INK, width=w)
    d.polygon([(cx-s*0.40,cy-s*0.36),(cx-s*0.31,cy-s*0.92),(cx-s*0.16,cy-s*0.38)], fill=(252,214,190))
    d.polygon([(cx+s*0.16,cy-s*0.38),(cx+s*0.31,cy-s*0.92),(cx+s*0.40,cy-s*0.36)], fill=(252,214,190))
    d.ellipse([cx-s*0.56,cy-s*0.34,cx+s*0.56,cy+s*0.62], fill=FUR, outline=INK, width=w)
    if face == "eyes":
        for k in (-1,1):
            if mood == "idle":
                d.ellipse([cx+k*s*0.26-s*0.075, cy-s*0.06, cx+k*s*0.26+s*0.075, cy+s*0.09], fill=INK)
            elif mood == "shock":
                d.ellipse([cx+k*s*0.26-s*0.12, cy-s*0.12, cx+k*s*0.26+s*0.12, cy+s*0.12], fill=WHITE, outline=INK, width=max(2,int(s*0.03)))
                d.ellipse([cx+k*s*0.26-s*0.05, cy-s*0.03, cx+k*s*0.26+s*0.05, cy+s*0.07], fill=INK)
            else:
                d.arc([cx+k*s*0.26-s*0.11, cy-s*0.10, cx+k*s*0.26+s*0.11, cy+s*0.07], 200, 340, fill=INK, width=max(3,int(s*0.04)))
    elif face == "full":
        for k in (-1,1):
            d.ellipse([cx+k*s*0.26-s*0.09, cy-s*0.08, cx+k*s*0.26+s*0.09, cy+s*0.10], fill=WHITE, outline=INK, width=max(2,int(s*0.025)))
            d.ellipse([cx+k*s*0.26-s*0.045, cy-s*0.02, cx+k*s*0.26+s*0.045, cy+s*0.07], fill=INK)
        d.line([(cx-s*0.36,cy-s*0.24),(cx-s*0.16,cy-s*0.30)], fill=INK, width=max(3,int(s*0.04)))
        d.line([(cx+s*0.16,cy-s*0.30),(cx+s*0.36,cy-s*0.24)], fill=INK, width=max(3,int(s*0.04)))
        d.ellipse([cx-s*0.24,cy+s*0.16,cx+s*0.24,cy+s*0.56], fill=(255,250,242), outline=INK, width=max(2,int(s*0.03)))
        d.polygon([(cx-s*0.07,cy+s*0.20),(cx+s*0.07,cy+s*0.20),(cx,cy+s*0.31)], fill=INK)
        d.arc([cx-s*0.09,cy+s*0.36,cx+s*0.09,cy+s*0.50], 20, 160, fill=INK, width=max(2,int(s*0.03)))
    # scarf (identity lives here)
    d.rounded_rectangle([cx-s*0.44,cy+s*0.56,cx+s*0.44,cy+s*0.74], radius=s*0.09, fill=AMBER, outline=INK, width=max(3,int(s*0.045)))
    d.polygon([(cx+s*0.10,cy+s*0.72),(cx+s*0.44,cy+s*0.80),(cx+s*0.30,cy+s*1.04),(cx+s*0.04,cy+s*0.92)], fill=AMBER, outline=INK, width=max(2,int(s*0.04)))

def main():
    W,H = 1560, 900
    img = Image.new("RGB",(W,H),CREAM); d=ImageDraw.Draw(img)
    for y in range(0,H,24):
        for x in range(0,W,24):
            if (x//24+y//24)%2==0: d.ellipse([x,y,x+3,y+3], fill=(231,223,206))
    d.text((W-60,70), ar_for("بملامح أو بدون؟"), font=F(72), fill=INK, anchor="rm")
    d.text((W-60,126), ar_for("الحكم الوحيد: هل يُقرأ على ٩٦ بكسل؟"), font=F(30), fill=(110,96,76), anchor="rm")
    for i,(key,label) in enumerate([("none","بلا ملامح"),("eyes","عينان فقط"),("full","ملامح كاملة")]):
        x = 300 + i*450
        fox(d, x, 380, 132, key)
        d.text((x, 570), ar_for(label), font=F(44), fill=INK, anchor="mm")
        small = Image.new("RGB",(160,160),CREAM); sd=ImageDraw.Draw(small)
        fox(sd, 80, 90, 54, key)
        img.paste(small.resize((96,96), Image.LANCZOS), (x-48, 630))
        d.text((x, 762), ar_for("٩٦ بكسل"), font=F(24), fill=(140,120,96), anchor="mm")
    d.text((W-60, 850), ar_for("القرار ليس ذوقاً: الملامح الكاملة تختفي على الجوال، والنقطتان تبقى"), font=F(28), fill=(110,96,76), anchor="rm")
    img.save("out/face_compare.png"); print("ok")

if __name__ == "__main__":
    main()
