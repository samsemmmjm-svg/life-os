# TESTING

## What runs in this environment
`npm run test` → `node test/run.mjs` (25 assertions, no GPU, no browser)

| Group | Checks |
|---|---|
| Geometry | finite vertices, index range, normals present, outward winding (signed volume), length/width budgets |
| Vehicle | assembles without throwing, mesh count, <20k tris, footprint incl. plume, wider than tall, sits on ground |
| Physics | acceleration, top speed clamp, forward axis, steering yaw, banking roll, boost drain, reset, determinism, 30 Hz vs 120 Hz parity, barrier clamp |
| DOM contract | every `getElementById` in `src/` exists in `index.html` (39 ids) |
| Ship gate | production build present, bundle has no CDN URL |

`npm run build` must pass before any hand-off.

## What cannot run here
- No GPU and no browser binary in this sandbox (see docs/capability-audit.md at repo root):
  headless chromium needs `libnss3`, apt is blocked, no root.
- Therefore **no frames have been rendered by the real pipeline**. Every claim about
  look and feel is unverified until a human screenshots it.

## Proxy visual check (CPU, no WebGL)
`node tools/dump-vehicle.mjs && python3 tools/preview_vehicle.py` writes four
`docs/preview-*.png` orthographic views of the hero vehicle with painter's-algorithm
shading. It validates silhouette, proportions and attachment (wings outside hull,
canopy above spine, emitters below belly) — not materials or lighting.

## Visual review protocol (human in the loop)
1. Open the build, press **F1** (perf) and **F6** (post off/on) to compare.
2. Capture with **F8** (full-res PNG download) at the camera presets below.
3. Send the PNGs; every issue is then a concrete diff, not a guess.

### Reproducible camera presets
| Shot | How to reproduce |
|---|---|
| A — hero rear | Menu screen, wait 3 s (orbit), F8 |
| B — chase gameplay | Start, hold W 6 s, press C once (close cam), F8 |
| C — city depth | Start, hold W + SHIFT 4 s, F8 |
| D — wet road | R to reset, look at gate at ~80 m, F8 |
| E — wireframe | F3 then F8 |
| F — post comparison | F6, wait 1 s, F8 (same frame, post off) |
