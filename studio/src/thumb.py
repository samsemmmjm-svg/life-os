"""YouTube thumbnail from the same engine — 1280x720, one numeral, one line.

    python3 src/thumb.py "99٪" "الكابلات" "في القاع" out/thumb_ep01.png
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from engine import Studio, W, H

def main():
    num, l1 = sys.argv[1], sys.argv[2]
    l2 = sys.argv[3] if len(sys.argv) > 4 else ""
    out = sys.argv[-1]
    scene = {"meta": {"title": "DEEP SIGNAL"}, "theme": {}, "shots": [{
        "id": "thumb", "dur": 4.0, "ease": "cut", "clock": num, "clock_size": 210,
        "clock_label": "", "chapter": None, "kicker": "DEEP SIGNAL",
        "title": [l1] + ([l2] if l2 else []), "note": None}]}
    st = Studio(scene, "fonts", chrome=False)   # no header, spine or timeline on a thumbnail
    fr = st.render(3.6)                         # after every reveal has landed
    fr = fr.crop((0, 130, W, H - 70)).resize((1280, 720), 3)
    fr.save(out, quality=92)
    print(out, fr.size)

if __name__ == "__main__":
    main()
