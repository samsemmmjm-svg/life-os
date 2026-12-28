"""Contact sheet: render N moments of a scene into one PNG grid for fast review.

    python3 src/sheet.py scripts/scene.json out/sheet.png 2,9,25 --cols 3
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw
from engine import Studio, load_scene


def main():
    scene_path, out = sys.argv[1], sys.argv[2]
    times = [float(x) for x in (sys.argv[3] if len(sys.argv) > 3 else "").split(",") if x.strip()]
    cols = int(sys.argv[4]) if len(sys.argv) > 4 else 3
    scene = load_scene(scene_path)
    st = Studio(scene, "fonts")
    if not times:
        times = [i * st.total / 9 for i in range(9)]
    tw = 640
    th = int(tw * 1080 / 1920)
    rows = (len(times) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * tw + (cols + 1) * 12, rows * th + (rows + 1) * 12), (12, 14, 18))
    d = ImageDraw.Draw(sheet)
    for i, t in enumerate(times):
        fr = st.render(t).resize((tw, th), Image.LANCZOS)
        x = 12 + (i % cols) * (tw + 12)
        y = 12 + (i // cols) * (th + 12)
        sheet.paste(fr, (x, y))
        d.text((x + 8, y + 6), f"{t:5.1f}s", fill=(120, 230, 255))
        d.rectangle([x, y, x + tw - 1, y + th - 1], outline=(40, 54, 68))
    sheet.save(out)
    print(f"{out}  {len(times)} frames  {sheet.size[0]}x{sheet.size[1]}")


if __name__ == "__main__":
    main()
