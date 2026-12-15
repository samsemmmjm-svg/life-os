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

## AI model

- `https://huggingface.co/edgetools/ddcolor/resolve/main/ddcolor-tiny-fp16.onnx` (primary)
- `https://huggingface.co/DVATRI/kolorizacia-models/resolve/main/ddcolor_tiny_mixed.onnx`
- `https://huggingface.co/toolsmonk/ddcolor-tiny/resolve/main/ddcolor_tiny_512_int8.onnx`

Input `float32 [1,3,512,512]` — grey sRGB rebuilt from the L channel, 0..1.
Output `float32 [1,2,512,512]` — Lab `a`,`b` in ≈[-128,127].
Licence: Apache-2.0 (DDColor, © Xiaoyang Kang et al.).

Override the model for testing with `?model=<url>`.

## Local dev

`dev/dummy-ddcolor.onnx` is a 480-byte stand-in with the same input/output signature
(`ab = 70·gray − 10`, `−60·gray + 35`), so the whole pipeline can be exercised without a
130 MB download:

```bash
python3 -m http.server 8123 --bind 0.0.0.0   # from this folder
# then open http://localhost:8123/index.html?model=dev/dummy-ddcolor.onnx
```

`ort/` holds ONNX Runtime Web 1.22.0 (MIT) — `ort.wasm.min.mjs` + the SIMD WASM binary.
