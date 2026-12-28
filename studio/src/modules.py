"""Visual modules. A 12-minute film can't be one giant numeral 80 times, so the
scene JSON can ask for a different body per beat:

    "vis": "ladder"   → staircase of growing magnitudes (time ladders, scale)
    "vis": "compare"  → proportion bars with % readouts
    "vis": "grid"     → abstract node network with travelling pulses (cables)

Every module is still a pure function of local time `lt`. Geometry is fixed:
caption block 200..~380, graphic band 470..880, timeline spine below.
"""
from __future__ import annotations
import math

CAP_TOP = 190
CAP_SIZE = 64
CAP_LEAD = 92
G_Y0, G_Y1 = 430, 880


def _e():
    import engine
    return engine


def _ink_h(font) -> int:
    """Real ink height, not the font's nominal size — NotoKufi's ink sits ~0.45x
    below the anchor line, which is exactly how headlines used to eat the graphics."""
    return font.getbbox("أبجد")[3]


def _wrap_note(st, d, shot, lt, y):
    e = _e()
    note = shot.get("note")
    if not note:
        return
    a = e.ease_out_expo(max(0.0, (lt - 0.40) / 0.55))
    st.text(d, (e.W - e.SAFE_X, y), note, st.font("Amiri-Regular", 38), (152, 176, 198), alpha=a)


def _cap_bottom(f, lines, lead):
    return CAP_TOP + (max(1, len(lines)) - 1) * lead + _ink_h(f)


def caption(st, d, shot, lt):
    e = _e()
    right = e.W - e.SAFE_X
    lines = shot.get("title", [])
    f = st.font("NotoKufi", shot.get("csize", CAP_SIZE), 800)
    lead = shot.get("clead", CAP_LEAD)
    for i, line in enumerate(lines):
        local = lt - 0.14 - i * 0.10
        st.words_line(d, right, CAP_TOP + i * lead, line, f, e.INK, reveal=max(0.0, local * 3.4))
    _wrap_note(st, d, shot, lt, _cap_bottom(f, lines, lead) + 20)


# ───────────────────────────────── ladder ─────────────────────────────────
def ladder(st, d, shot, lt, top=G_Y0):
    """Ascending staircase, RTL. label | bar | value — nothing overlaps."""
    e = _e()
    items = shot["items"]
    n = len(items)
    right = e.W - e.SAFE_X - 10
    label_w = 232
    bar_x = right - label_w
    max_len = bar_x - (e.SAFE_X + 150)
    row = (G_Y1 - top) / max(1, n)
    h = min(46, row * 0.60)
    active = shot.get("active", n - 1)
    vs = 40 if row >= 56 else 31
    fv = st.font("NotoKufi", vs, 820)
    fl = st.font("Amiri-Regular", 30 if row >= 56 else 26)
    for i, it in enumerate(items):
        p = max(0.0, min(1.0, (lt - 0.16 - i * 0.16) / 0.55))
        if p <= 0:
            continue
        g = e.ease_out_expo(p)
        cy = top + i * row + row / 2
        L = max_len * (0.34 + 0.66 * (i + 1) / n) * g
        hot = i == active
        if hot:
            pulse = 0.5 + 0.5 * math.sin(lt * 3.2)
            fill = (255, 122, 47, int(215 + 40 * pulse))
        elif i < active:
            fill = (52, 80, 100, 240)
        else:
            fill = (34, 50, 66, 215)
        d.rectangle([bar_x - L, cy - h / 2, bar_x, cy + h / 2], fill=fill)
        if hot:
            d.rectangle([bar_x - L, cy - h / 2, bar_x - L + 3, cy + h / 2], fill=(255, 198, 150, 255))
        st.text(d, (right, cy), it["label"], fl, e.INK if hot else (146, 170, 190), anchor="rm", alpha=min(1, p * 1.3))
        st.text(d, (bar_x - L - 18, cy), it["value"], fv, e.AMBER if hot else (176, 200, 220),
                anchor="rm", alpha=min(1, p * 1.6))
    lab = shot.get("axis")
    if lab:
        st.text(d, (right, G_Y1 + 16), lab, st.font("NotoKufi", 22, 500), (96, 120, 140))


# ──────────────────────────────── compare ────────────────────────────────
def compare(st, d, shot, lt, top=G_Y0):
    """One bar, split into shares — 99 against 1 is a single picture, not two rows.
    Percentages land inside the wide segments, outside the slivers."""
    e = _e()
    items = shot["items"]
    right = e.W - e.SAFE_X
    left = e.SAFE_X + 150
    span = right - left
    total = sum(it["pct"] for it in items) or 1
    y = top + 54
    h = 104
    fp = st.font("NotoKufi", 62, 860)
    fl = st.font("NotoKufi", 30, 700)
    fn = st.font("Amiri-Regular", 30)
    grow = e.ease_out_expo(max(0.0, (lt - 0.14) / 0.85))
    # track
    d.rectangle([left, y, right, y + h], fill=(14, 24, 34, 225))
    x = right
    marks = []
    for i, it in enumerate(items):
        w = span * (it["pct"] / total) * grow
        hot = it.get("hot", i == 0)
        col = (255, 122, 47) if hot else (52, 90, 114)
        d.rectangle([x - w, y, x, y + h], fill=col + (255,))
        if i:
            d.line([(x - w, y), (x - w, y + h)], fill=(8, 12, 16, 255), width=3)
        marks.append((x - w, x, hot, it))
        x -= w
    # numbers + labels, after the bar is drawn
    for i, (x0, x1, hot, it) in enumerate(marks):
        w = x1 - x0
        label = f"{it['pct']}٪"
        tw = fp.getlength(e.ar(label))
        ty = y + h / 2
        if w > tw + 54:
            st.text(d, ((x0 + x1) / 2, ty), label, fp, e.BG0 if hot else e.INK, anchor="mm",
                    alpha=min(1, grow * 1.5))
        elif w > 12:
            st.text(d, (x1 - w - 16, ty), label, fp, e.AMBER, anchor="rm", alpha=min(1, grow * 1.5))
        else:
            st.text(d, (x1 - w - 16, ty), label, fp, e.AMBER, anchor="rm", alpha=min(1, grow * 1.5))
        # label sits under its share, right-aligned to the segment edge for RTL
        la = e.ease_out_expo(max(0.0, (lt - 0.55 - i * 0.10) / 0.5))
        # a sliver at the far left can't anchor right — it would break the safe area
        wide = x1 - left > 240
        ax, anc = (x1, "ra") if wide else (left, "la")
        st.text(d, (ax, y + h + 30), it["label"], fl, e.INK if hot else (158, 182, 202), anchor=anc, alpha=la)
        if it.get("note"):
            st.text(d, (ax, y + h + 76), it["note"], fn, (126, 150, 170), anchor=anc, alpha=la)
    lab = shot.get("axis")
    if lab:  # left side: the caption note owns the right
        st.text(d, (left, y - 20), lab, st.font("NotoKufi", 22, 500), (96, 120, 140), anchor="la")


# ───────────────────────────────── index ──────────────────────────────────
def index_board(st, d, shot, lt, top=G_Y0):
    """The promise screen: every entry of the film on one board, numbered RTL.
    Cards are one line each — a board you can scan in two seconds, not a poster."""
    e = _e()
    items = shot["items"]
    cols = shot.get("cols", 4)
    rows = (len(items) + cols - 1) // cols
    right = e.W - e.SAFE_X - 10
    left = e.SAFE_X + 150
    span = right - left
    cw = span / cols
    ch = 84
    block = rows * ch + (rows - 1) * 14
    y0 = top + max(0, ((G_Y1 - top) - block) / 2)
    fn = st.font("NotoKufi", 44, 860)
    fl = st.font("Amiri-Regular", 29)
    for i, it in enumerate(items):
        p = max(0.0, min(1.0, (lt - 0.16 - i * 0.08) / 0.40))
        if p <= 0:
            continue
        g = e.ease_out_expo(p)
        r, c = divmod(i, cols)          # RTL: first item top-right
        cx1 = right - c * cw
        cx0 = cx1 - cw + 16
        cy0 = y0 + r * (ch + 14)
        cy1 = cy0 + ch
        cyc = (cy0 + cy1) / 2
        hot = i == shot.get("active", -1)
        d.rectangle([cx0, cy0, cx1, cy1], fill=(255, 122, 47, int(232 * g)) if hot else (17, 28, 40, int(222 * g)))
        if not hot:
            d.line([(cx0, cy1), (cx1, cy1)], fill=(66, 92, 114, int(210 * g)), width=2)
        st.text(d, (cx1 - 16, cyc), f"{i + 1:02d}", fn, e.BG0 if hot else (255, 122, 47), anchor="rm", alpha=g)
        st.text(d, (cx1 - 96, cyc), it, fl, e.BG0 if hot else (196, 216, 230), anchor="rm", alpha=g)


# ───────────────────────────────── grid ──────────────────────────────────
def grid(st, d, shot, lt, top=G_Y0):
    """Abstract network: nodes + edges, light pulses running along the edges."""
    e = _e()
    nodes = shot["nodes"]
    edges = shot["edges"]
    x0, x1 = e.SAFE_X + 150, e.W - e.SAFE_X - 60
    y0, y1 = top + 20, G_Y1 - 30
    P = [(x0 + nx * (x1 - x0), y0 + ny * (y1 - y0)) for nx, ny in nodes]
    reveal = e.ease_out_expo(max(0.0, (lt - 0.10) / 0.7))
    wm = shot.get("waterline")
    if wm:
        wy = y0 - 6
        for xx in range(int(x0), int(x1), 26):
            d.line([(xx, wy), (xx + 13, wy)], fill=(92, 138, 168, int(120 * reveal)), width=2)
        st.text(d, (x1, wy - 34), wm, st.font("NotoKufi", 22, 500), (104, 134, 156), anchor="ra",
                alpha=reveal)
    for a, b in edges:
        ax, ay = P[a]
        bx, by = P[b]
        d.line([(ax, ay), (bx, by)], fill=(96, 142, 170, int(185 * reveal)), width=4)
    for k, (a, b) in enumerate(edges):
        ax, ay = P[a]
        bx, by = P[b]
        ph = (lt * 0.55 + k * 0.137) % 1.0
        if ph < 0.02 or reveal < 0.5:
            continue
        px, py = ax + (bx - ax) * ph, ay + (by - ay) * ph
        r = 4.2
        d.ellipse([px - r, py - r, px + r, py + r], fill=(127, 227, 255, int(215 * reveal)))
    for i, (px, py) in enumerate(P):
        hot = i in shot.get("hot", [])
        if hot:
            pulse = 0.5 + 0.5 * math.sin(lt * 3.0 + i)
            rr = 22 + 10 * pulse
            d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=(255, 122, 47, int(52 * reveal)))
            d.ellipse([px - 11, py - 11, px + 11, py + 11], fill=(255, 122, 47, int(255 * reveal)))
        else:
            d.ellipse([px - 13, py - 13, px + 13, py + 13], fill=(150, 200, 226, int(26 * reveal)))
            d.ellipse([px - 7, py - 7, px + 7, py + 7], fill=(206, 230, 244, int(235 * reveal)))
    lab = shot.get("axis")
    if lab:
        st.text(d, (e.W - e.SAFE_X, G_Y1 + 16), lab, st.font("NotoKufi", 22, 500), (96, 120, 140))


MODULES = {"ladder": ladder, "compare": compare, "grid": grid, "index": index_board}


def band_top(st, shot):
    """First safe y for graphics: caption stack + note must finish above it."""
    import engine
    lines = shot.get("title", []) or [""]
    lead = shot.get("clead", CAP_LEAD)
    f = engine.ImageFont.truetype(engine.os.path.join(st.fonts_dir, f"{shot.get('capfont','NotoKufi')}.ttf"),
                                  shot.get("csize", CAP_SIZE))
    top = _cap_bottom(f, lines, lead)
    if shot.get("note"):
        top += 20 + 62
    return max(G_Y0, top + 26)


def draw(st, d, shot, lt):
    caption(st, d, shot, lt)
    fn = MODULES.get(shot.get("vis"))
    if fn:
        fn(st, d, shot, lt, band_top(st, shot))
