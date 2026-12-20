# ARCHITECTURE

```
index.html            DOM shell: boot, fatal, menu, HUD, drawer, diagnostics
src/main.js           boot + global error trap
src/core/App.js       state machine, render loop, input wiring, settings application
src/core/Settings.js  presets + persistence (localStorage gz.settings.v1)
src/core/Input.js     keyboard mapping -> named actions, edge-triggered presses
src/core/Diagnostics.js perf overlay, dev bar, screenshot, fatal surface
src/core/mathx.js     clamp/damp/RNG (mulberry32)/noise — no deps
src/render/Env.js     procedural equirect -> PMREM environment
src/render/SkyDome.js shader sky: gradient, city glow, clouds, moon, lightning
src/render/PostFX.js  EffectComposer: Render -> Bloom -> Grade -> Output
src/render/Materials.js canvas-generated asphalt, facades, billboards, carbon
src/world/World.js    owns sky/lights/highway/city/traffic/rain, recycling
src/world/Highway.js  7 recycled 220 m segments, merged draw calls
src/world/City.js     4 archetypes, per-segment merged mesh, billboards, holograms
src/world/Traffic.js  pooled InstancedMesh traffic (2 draw calls total)
src/world/Rain.js     line-shader rain + wet-road sparkle
src/vehicle/hull.js   loft/extrude builders + geometry validation helpers
src/vehicle/Vehicle.js hero mesh assembly + visual animation
src/vehicle/physics.js pure fixed-timestep arcade physics (no three.js)
src/camera/ChaseCamera.js spring follow, FOV, roll, shake, photo orbit
src/audio/AudioEngine.js Web Audio graph, fully procedural
src/ui/HUD.js|Menu.js DOM overlays
```

## Key numbers
- Road: 26 m wide, 13 m half-width, barriers at ±13.35
- Vehicle: 5.65 m hull, 2.44 m wingspan, hover 0.85 m
- World recycle: 7 × 220 m highway / city segments, traffic pool 24
- Physics: fixed 1/120 s substeps, max 16 per frame
- Pixel budget: ≤ 2.6 M drawing-buffer pixels (auto-clamped)

## Why this shape
- Everything procedural → no asset downloads, deterministic builds, tiny payload (98 kB app + 537 kB three).
- World objects recycle instead of streaming; zero allocation in the frame loop.
- Physics is pure JS with no three.js import → it runs and is tested under Node.
