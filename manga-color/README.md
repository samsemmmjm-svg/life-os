# Manga Color Studio

Single-file, client-side colouring studio for manga / line-art pages. No build step, no server, no uploads.

Open `index.html` from any static host (it is published at
`https://samsemmmjm-github-io/life-os/manga-color/`).

## Features

| Tool | What it does |
| --- | --- |
| **تلوين بالذكاء الاصطناعي** | Runs **DDColor-tiny** (ICCV 2023) in the browser through ONNX Runtime Web. Predicts CIELAB `a`/`b` chroma at 512×512, then recombines it with the full-resolution luminance of your image, so lines and detail stay untouched and only colour is invented. The model (~130 MB) is downloaded once from the Hugging Face Hub and kept in the browser Cache API. |
| تلوين تلقائي | Fast heuristic fallback: segments the page at the ink lines (connected components on a 1000 px copy) and assigns paper / hair / skin / clothing colours. Runs automatically while the AI model is not loaded yet. |
| تعبئة | Gradient-tolerant bucket fill that stops at the ink lines. |
| فرشاة / قطّارة | Brush with size control, eyedropper. |
| قبل / بعد | Hides every colour layer for comparison. |
| تنزيل | PNG export at the original resolution. |

Everything happens in the browser: the image never leaves the device.

## AI engines

| Preset | Model | Input | Size | Notes |
| --- | --- | --- | --- | --- |
| **سريع ٥٧MB** (default) | Pix2Pix / U-Net fine-tuned on COCO (`alexcsl10`) | `[1,1,256,256]`, L/50−1 | 57.6 MB | 4× fewer pixels than DDColor, best for phones |
| **جودة عالية ١٠٧MB** | DDColor-tiny (ICCV 2023) | `[1,3,512,512]` grey sRGB 0..1 | 107–130 MB | sharper chroma, heavier |

Both output Lab chroma, which is upsampled onto the **full-resolution luminance** of the source,
then a chroma auto-gain lifts models that come back too neutral (common on white manga pages).

If loading fails the app opens a diagnostics sheet with the failing step, the browser/backend
facts, the model URLs (downloadable in a new tab) and a **local `.onnx` picker** so a model can be
loaded from disk when the network is the problem.

## AI model

- `https://huggingface.co/edgetools/ddcolor/resolve/main/ddcolor-tiny-fp16.onnx` (primary)
- `https://huggingface.co/DVATRI/kolorizacia-models/resolve/main/ddcolor_tiny_mixed.onnx`
- `https://huggingface.co/toolsmonk/ddcolor-tiny/resolve/main/ddcolor_tiny_512_int8.onnx`

Input `float32 [1,3,512,512]` — grey sRGB rebuilt from the L channel, 0..1.
Output `float32 [1,2,512,512]` — Lab `a`,`b` in ≈[-128,127].
Licence: Apache-2.0 (DDColor, © Xiaoyang Kang et al.).

Override the model for testing with `?model=<url>`.

## Speed

| Lever | Effect |
| --- | --- |
| **WebGPU** execution provider (auto-detected, falls back to WASM) | typically 5–15× faster than single-threaded WASM |
| **Multi-threaded WASM** — `sw.js` injects `COOP`/`COEP` (GitHub Pages can't send headers, a service worker can) | 2–3× on CPU, effective from the second page load |
| **int8 model first on CPU** (\`toolsmonk\`), fp16 first on GPU | less memory traffic where it matters |
| No separate probe inference — the real output is validated | removes one whole 512×512 forward pass |
| LUT-based L\* / sRGB conversion in the composite loop | keeps the full-resolution composite under a second |

The model itself is the floor: DDColor-tiny at 512×512 is a few seconds on a phone GPU and
tens of seconds on a single WASM core. The footer pill shows which backend is live (`AI: WebGPU ⚡` / `AI: WASM ×4`).

## Local dev

`dev/dummy-ddcolor.onnx` is a 480-byte stand-in with the same input/output signature
(`ab = 70·gray − 10`, `−60·gray + 35`), so the whole pipeline can be exercised without a
130 MB download:

```bash
python3 -m http.server 8123 --bind 0.0.0.0   # from this folder
# then open http://localhost:8123/index.html?model=dev/dummy-ddcolor.onnx
```

`ort/` holds ONNX Runtime Web 1.22.0 (MIT) — `ort.wasm.min.mjs` + the SIMD WASM binary.
