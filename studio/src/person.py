import sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw, ImageFont
from engine import ar_for

CREAM=(247,242,231); INK=(17,17,20); WHITE=(255,255,255)
SKIN=(250,232,214); AMBER=(245,130,32); GREY=(178,182,190); HAIR=(28,26,32)

def F(s): return ImageFont.truetype("fonts/Lalezar-Regular.ttf", s)

def limb(d, pts, w, fill, ol=INK, ow=None):
    ow = ow or max(2, int(w*0.34))
    d.line(pts, fill=ol, width=w+2*ow, joint="curve")
    for p in pts:
        d.ellipse([p[0]-(w/2+ow)]+[p[1]-(w/2+ow)]+[p[0]+(w/2+ow)]+[p[1]+(w/2+ow)], fill=ol)
    d.line(pts, fill=fill, width=w, joint="curve")
    for p in pts:
        d.ellipse([p[0]-w/2,p[1]-w/2,p[0]+w/2,p[1]+w/2], fill=fill)

def head_faceless(d, cx, cy, s, w):
    d.ellipse([cx-s, cy-s, cx+s, cy+s], fill=SKIN, outline=INK, width=w)
    # hair dome
    d.pieslice([cx-s*1.09, cy-s*1.12, cx+s*1.09, cy+s*0.62], 180, 360, fill=HAIR, outline=INK, width=w)
    # wavy fringe
    for k in (-0.62, -0.2, 0.22, 0.64):
        d.ellipse([cx+k*s-s*0.26, cy-s*0.10-s*0.22, cx+k*s+s*0.26, cy-s*0.10+s*0.26], fill=HAIR)
    d.pieslice([cx-s*1.09, cy-s*1.12, cx+s*1.09, cy+s*0.62], 180, 360, outline=None)
    for k in (-1,1):
        d.arc([cx+k*s*0.95-s*0.42, cy-s*0.30-s*0.45, cx+k*s*0.95+s*0.42, cy-s*0.30+s*0.45], 300, 60, fill=INK, width=w)
    # cowlick
    d.line([(cx-s*0.10, cy-s*1.05),(cx-s*0.26, cy-s*1.32),(cx+s*0.02, cy-s*1.28)], fill=INK, width=max(3,int(w*0.9)), joint="curve")

def head_smiley(d, cx, cy, s, w):
    d.ellipse([cx-s, cy-s, cx+s, cy+s], fill=WHITE, outline=INK, width=w)
    for k in (-1,1):
        d.ellipse([cx+k*s*0.36-s*0.075, cy-s*0.18, cx+k*s*0.36+s*0.075, cy-s*0.18+s*0.15], fill=INK)
    d.arc([cx-s*0.42, cy-s*0.16, cx+s*0.42, cy+s*0.55], 25, 155, fill=INK, width=max(3,int(s*0.075)))

def body(d, cx, cy, s, w, kind, pose):
    sh_y = cy + s*1.42
    hw   = s*1.18
    hip  = cy + s*3.10
    shirt = WHITE if kind=="faceless" else GREY
    d.polygon([(cx-hw,sh_y),(cx+hw,sh_y),(cx+hw*0.95,hip),(cx-hw*0.95,hip)], fill=shirt, outline=INK, width=w)
    # legs
    for k in (-1,1):
        limb(d,[(cx+k*s*0.62,hip),(cx+k*s*0.70,cy+s*4.45)], int(s*0.32), INK, INK, 0)
        d.ellipse([cx+k*s*0.70-s*0.34, cy+s*4.42-s*0.17, cx+k*s*0.70+s*0.46, cy+s*4.42+s*0.20], fill=INK)
    # neck
    d.rectangle([cx-s*0.28, cy+s*0.92, cx+s*0.28, sh_y+2], fill=SKIN, outline=INK, width=w)
    if kind=="faceless":
        d.rounded_rectangle([cx-hw*0.92, sh_y-s*0.14, cx+hw*0.92, sh_y+s*0.34], radius=s*0.22, fill=AMBER, outline=INK, width=w)
        d.polygon([(cx+hw*0.35,sh_y+s*0.28),(cx+hw*0.92,sh_y+s*0.44),(cx+hw*0.72,sh_y+s*1.24),(cx+hw*0.20,sh_y+s*1.02)], fill=AMBER, outline=INK, width=w)
    aw = int(s*0.36)
    L=(cx-hw*0.92, sh_y+s*0.16); R=(cx+hw*0.92, sh_y+s*0.16)
    if pose=="idle":
        limb(d,[L,(cx-s*1.55,cy+s*2.55),(cx-s*1.10,cy+s*2.95)],aw,shirt)
        limb(d,[R,(cx+s*1.55,cy+s*2.55),(cx+s*1.10,cy+s*2.95)],aw,shirt)
    elif pose=="point":
        limb(d,[L,(cx-s*1.80,cy+s*2.35),(cx-s*0.80,cy+s*2.62)],aw,shirt)
        limb(d,[R,(cx+s*1.85,cy+s*1.70),(cx+s*2.85,cy+s*1.58)],aw,shirt)
        d.line([(cx+s*2.85,cy+s*1.58),(cx+s*3.22,cy+s*1.54)], fill=INK, width=max(4,int(aw*0.5)))
    elif pose=="shock":
        limb(d,[L,(cx-s*2.05,cy+s*0.85),(cx-s*2.35,cy-s*0.12)],aw,shirt)
        limb(d,[R,(cx+s*2.05,cy+s*0.85),(cx+s*2.35,cy-s*0.12)],aw,shirt)
        for k in (-1,1):
            d.ellipse([cx+k*s*2.35-s*0.20, cy-s*0.30, cx+k*s*2.35+s*0.20, cy-s*0.30+s*0.36], fill=SKIN, outline=INK, width=w)
    elif pose=="crossed":
        limb(d,[L,(cx-s*1.45,cy+s*2.20),(cx+s*0.95,cy+s*2.05)],aw,shirt)
        limb(d,[R,(cx+s*1.45,cy+s*2.20),(cx-s*0.95,cy+s*2.55)],aw,shirt)

def figure(img, cx, cy, s, kind, pose):
    d = ImageDraw.Draw(img)
    w = max(3, int(s*0.13))
    body(d, cx, cy, s, w, kind, pose)
    if kind=="faceless": head_faceless(d, cx, cy, s, w)
    else: head_smiley(d, cx, cy, s, w)

def sheet(path):
    W,H = 1800, 1080
    img = Image.new("RGB",(W,H),CREAM); d=ImageDraw.Draw(img)
    for y in range(0,H,26):
        for x in range(0,W,26):
            if (x//26+y//26)%2==0: d.ellipse([x,y,x+3,y+3], fill=(232,224,208))
    d.text((W-60,64), ar_for("نسختان · أربع أوضاع"), font=F(64), fill=INK, anchor="rm")
    d.text((W-60,116), ar_for("التعبير كله من الجسم والإيدين — الوجه ما يتكلم"), font=F(28), fill=(120,104,82), anchor="rm")
    poses = [("idle","عادي"),("point","يشير"),("shock","منصدم"),("crossed","مشكّك")]
    cols = [300, 720, 1150, 1570]
    for row,(kind,label) in enumerate([("faceless","بلا وجه"),("smiley","وجه بسيط")]):
        cy = 355 + row*425
        s = 40
        for (pose,pl), x in zip(poses, cols):
            figure(img, x, cy, s, kind, pose)
            d.text((x, cy+250), ar_for(pl), font=F(28), fill=(120,104,82), anchor="mm")
        d.text((145, cy-150), ar_for(label), font=F(38), fill=INK, anchor="mm")
        ic = Image.new("RGB",(240,260),CREAM)
        figure(ic, 120, 110, 34, kind, "idle")
        img.paste(ic.resize((84,91), Image.LANCZOS), (103, cy-70))
        d.text((145, cy+52), ar_for("٩٦ بكسل"), font=F(20), fill=(150,130,104), anchor="mm")
    img.save(path); print(path)

if __name__=="__main__":
    sheet(sys.argv[1] if len(sys.argv)>1 else "out/person_sheet.png")
