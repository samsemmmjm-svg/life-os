# Big Muscles — meme bulger

Single-file, client-side tool: drop a photo, drag the circle over the muscle (or anything),
pick strength / size and press **كبّر**. Every press re-writes the working canvas, so pressing
repeatedly keeps bulking the same region (which is the joke).

- Radial displacement warp (`k = 1 + strength·(1 − t²)`, inverse-mapped with bilinear sampling),
  applied only to the circle's bounding box so it stays instant on phone photos.
- Live preview on drag / slider change, **undo** (8 steps), **before/after** (press and hold),
  **PNG export** at the original resolution.
- Meme extras: `POW` burst and comic speed lines, drawn as canvas paths (no emoji, so they render
  the same everywhere).
- Drag & drop, file picker, clipboard paste. Nothing is uploaded — all processing is local.

Published at `https://samsemmmjm-svg.github.io/life-os/meme-muscles/`.
