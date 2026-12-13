#!/usr/bin/env python3
"""Bundle the whole game into ONE self-contained HTML file.

All PNG assets are inlined as base64 data URLs, so the result can be opened
directly from disk (file://) with no web server.

Output: game/DRAGON_BALL_PIXEL_WARRIORS.html
"""
import base64
import json
import os
import re

GAME = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'game')
ASSETS = os.path.join(GAME, 'assets')
OUT = os.path.join(GAME, 'DRAGON_BALL_PIXEL_WARRIORS.html')

JS_FILES = ['js/assets_manifest.js', 'js/font.js', 'js/audio.js',
            'js/fighter.js', 'js/engine.js', 'js/main.js']


def data_url(path):
    ext = os.path.splitext(path)[1].lower()
    mime = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
            '.gif': 'image/gif', '.webp': 'image/webp'}.get(ext, 'application/octet-stream')
    with open(path, 'rb') as f:
        return f'data:{mime};base64,' + base64.b64encode(f.read()).decode('ascii')


def main():
    with open(os.path.join(GAME, 'index.html'), encoding='utf-8') as f:
        html = f.read()

    # 1. inline every asset as a data URL inside a lookup table
    files = sorted(os.listdir(ASSETS))
    table = {}
    for name in files:
        if name.endswith('.png'):
            table[name] = data_url(os.path.join(ASSETS, name))
    table_js = 'const EMBEDDED_ASSETS = ' + json.dumps(table) + ';\n'

    # 2. concatenate the game scripts
    scripts = []
    for rel in JS_FILES:
        with open(os.path.join(GAME, rel), encoding='utf-8') as f:
            scripts.append(f'/* ===== {rel} ===== */\n' + f.read())
    bundle = table_js + '\n'.join(scripts)

    # 3. point the asset loader at the embedded table (no network, no file:// issues)
    bundle = bundle.replace(
        "  if (!IMG_CACHE[name]) {\n    const im = new Image();\n    im.src = ASSET_BASE + name;\n    IMG_CACHE[name] = im;\n  }\n  return IMG_CACHE[name];",
        "  if (!IMG_CACHE[name]) {\n    const im = new Image();\n    im.src = (typeof EMBEDDED_ASSETS !== 'undefined' && EMBEDDED_ASSETS[name])\n      ? EMBEDDED_ASSETS[name]\n      : ASSET_BASE + name;\n    IMG_CACHE[name] = im;\n  }\n  return IMG_CACHE[name];")

    # 4. remove the touchpad markup? no - keep it, it is hidden on desktop.
    single = html
    single = single.replace('<title>Dragon Ball Pixel Warriors</title>',
                            '<title>Dragon Ball Pixel Warriors - Single File</title>')
    # strip external script tags and inject the bundle
    single = re.sub(r'\s*<script src="js/[^"]+"></script>', '', single)
    single = single.replace('</body>', f'<script>\n{bundle}\n</script>\n</body>')

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(single)
    size = os.path.getsize(OUT) / 1024
    print(f'wrote {OUT}  ({size:.0f} KB, {len(table)} embedded images)')


if __name__ == '__main__':
    main()
