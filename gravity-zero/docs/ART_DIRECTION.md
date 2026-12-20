# ART DIRECTION

## Palette
| Role | Hex | Where |
|---|---|---|
| Deep space blue | `#04070f` | background, fog base |
| Midnight steel | `#3b4553` | hero body panels (mid-grey, *not* black — black chrome vanishes at night) |
| Electric cyan | `#39e0ff` / `#4fe4ff` | identity strips, engine rings, gate neon |
| Plasma violet | `#a45cff` | anti-grav emitters under the hull |
| Magenta | `#ff3ea5` | distant signage accents only |
| Engine amber | `#ff9b3d` | light poles, exhaust heat |
| Alarm red | `#ff2a3c` | aviation lights, brake bar |

## Rules we hold
1. **The car is the brightest object on screen.** Emissive strips on the flanks guarantee
   readability even when a building occludes the key light.
2. **Restraint over rainbow.** Cyan + violet dominate; magenta and amber are accents
   under 10% of screen area.
3. **Depth through atmosphere, not darkness.** `FogExp2` at 0.0042 plus a lit horizon
   band gives separation between the near corridor and the far skyline.
4. **No flat fills.** Every large surface has a texture (asphalt, facade, carbon) or a
   gradient (sky, road streaks).
5. **Bloom threshold 0.72.** Only genuinely emissive pixels bloom; the environment never
   washes out. This was a hard requirement after a previous project blew out to white.

## Composition from the chase camera
- Road vanishing point sits slightly above the horizon line → speed sensation.
- City walls at 26–330 m create a canyon; the opening stays over the road.
- Gates every ~2 segments give a repeating silhouette beat at 220 m spacing.

## Typography
Inter / SF stack, uppercase, 0.2–0.5em tracking, thin weights (200–400),
numerals tabular so the speedometer does not jitter.
