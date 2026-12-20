# Capability audit — Arena agent sandbox (verified 2026-12-10)

| Area | Status | Evidence |
|---|---|---|
| Real filesystem | ✅ | 19 GB free, read/write/edit files |
| Shell (bash) | ✅ | 2 vCPU, 3 GB RAM, uid 1001 (no root, no sudo) |
| npm install | ✅ | installed three@0.187, vite@8.4.4, ws, jsdom, lodash |
| pip install | ✅ | numpy, scipy, trimesh, matplotlib, pillow, shapely, qrcode |
| Local server + public preview | ✅ | python http.server on 0.0.0.0:8000, live URL works |
| Persistent workspace | ✅ | repo + snapshot; /tmp is not persisted |
| git / GitHub / PRs | ✅ | gh authenticated, PRs #76 #77 merged |
| ZIP export | ✅ | `zip -r` produced 15 MB archive |
| Image generation | ✅ | generate_image tool used this session |
| 3D mesh output (GLB) | ✅ | 796-tri hair mesh, watertight, 1 material |
| GLB import / inspect | ✅ | trimesh load, three GLTFLoader module resolves |
| Offline 3D render (CPU) | ✅ | matplotlib raster ~0.1 s/frame @500 px |
| Procedural textures | ✅ | ImageMagick + PIL/numpy |
| Procedural audio (WAV) | ✅ | numpy + wave stdlib |
| Logic tests in Node | ✅ | jsdom DOM + events OK |
| WebSocket server | ✅ | ws echo roundtrip OK on :8099 |
| Web search / page fetch | ✅ | web_search tool |
| Sandbox egress | 🟡 | only github, npm, PyPI (+codeload/api). jsdelivr, unpkg, raw.githubusercontent, storage.googleapis, deb.debian.org all blocked |
| Headless browser | 🔴 | no chromium/firefox; playwright download blocked; @sparticuz/chromium needs libnss3/nspr (absent, apt blocked, no root) |
| GPU / WebGL context | 🔴 | no /dev/dri, no nvidia-smi, headless-gl will not build |
| Run / screenshot games | 🔴 | follows from the two above |
| Blender | 🔴 | not installed, cannot install |
| Image → 3D conversion | 🔴 | no local model, no external API reachable |
| Rigging / skinning / animation export | 🔴 | no Blender, trimesh cannot author skins |
| Video encode (mp4) | 🔴 | no ffmpeg (GIF/APNG only) |
| Sub-agents / delegation | 🔴 | no tool exists |
| Model identity disclosure | ⚪ | not available to me / not disclosed |
