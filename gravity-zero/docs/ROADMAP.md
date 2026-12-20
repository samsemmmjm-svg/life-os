# ROADMAP — GRAVITY ZERO / NEON DESCENT

## Milestone 1 — vertical slice (SHIPPED, awaiting visual review)
- [x] Vite + three.js (local npm, zero runtime CDN), modular ES modules
- [x] Hero vehicle: lofted hull, canopy, wings, fins, twin plasma nacelles, belly emitters, light strips
- [x] Elevated highway: recycled segments, barriers, lane dashes, joints, light poles, neon gates, boost pads
- [x] Procedural megacity: 4 archetypes, merged geometry, emissive facades, billboards, holograms, sky bridges
- [x] Distant skyline ring + moon + volumetric-ish cloud shader + lightning flashes
- [x] Rain (line shader, camera-follow wrap) + wet-road sparkle + asphalt/roughness maps
- [x] PBR, ACES tone mapping, selective bloom (threshold 0.72), grade pass (CA / vignette / grain)
- [x] Arcade physics at fixed 120 Hz, boost, drift, hover, banking, impact shake
- [x] Chase camera: 4 modes, spring follow, dynamic FOV, anticipation, roll
- [x] HUD, pause, game over, local best score
- [x] 4 graphics presets + per-setting overrides, persisted in localStorage
- [x] Diagnostics: F1 perf, F2 free cam, F3 wireframe, F4 collision, F6 post, F7 lighting, F8 shot, F10 dev bar, `?debug`
- [x] Procedural audio (engine, wind, rain, thunder, boost, impact, UI)

## Milestone 2 — feedback pass (blocked on screenshots)
- [ ] Rebalance exposure / bloom from real captures
- [ ] Tune city density near the road so the corridor reads deeper
- [ ] Vehicle detail pass: panel gaps, vents, rear brake cluster, underglow
- [ ] Rain splashes on the deck, spray behind the car, wipers-less lens droplets
- [ ] Engine heat distortion (screen-space refraction strip)

## Milestone 3 — systems
- [ ] Tunnel sections + downhill gradient (road height field)
- [ ] Broken road / jump ramps with real airborne physics
- [ ] Pickups, damage model with sparks, shields
- [ ] Multiple vehicle archetypes (garage)
- [ ] Touch controls for phones

## Milestone 4 — presentation
- [ ] Photo mode filters, depth of field
- [ ] Replay ghost of best run
- [ ] Daily seed leaderboard (needs a backend; out of scope today)

## Known gaps (honest)
- No adaptive-resolution governor yet: `renderScale` is manual.
- City biology is static — no flying traffic between towers yet.
- No touch input: PC only in this build.
