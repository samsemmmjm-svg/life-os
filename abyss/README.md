# PROJECT ABYSS

A first-person psychological horror descent into **Deep Station K-11**, 11,000 metres under the surface.
Everything is generated at runtime — geometry, textures, the ocean outside the glass, the creature, and the
sound. There are **no image, model or audio files** in this project and **no CDN**: the whole build is
`three` from npm plus code.

## Run it

```bash
cd abyss
npm install
npm run dev      # http://localhost:8000
npm run build    # static output in dist/
npm test         # 120 assertions, no browser needed
```

## Controls — desktop

| Key | Action |
|---|---|
| `W A S D` | move |
| mouse | look (click to capture the pointer) |
| `Shift` | sprint (drains stamina) |
| `Ctrl` / `C` | crouch |
| `E` | interact — doors, terminals, valves, cards, the pod |
| `F` | flashlight |
| `Esc` | pause |

## Controls — phone

The game detects a coarse pointer and switches to touch on its own:

* **left half** — drag anywhere to spawn a thumbstick (walk)
* **right half** — drag to look
* **USE** — interact · **LAMP** — flashlight · **RUN** — hold to sprint · **DUCK** — toggle crouch
* **II** (top right) — pause

It asks for fullscreen + landscape on start (if the browser agrees) and picks the **low** preset on the
first run: 0.66 render scale, no shadows, fewer particles, bloom still on. Change it any time in
SETTINGS — that drawer is the whole quality story.

Debug keys: `F1` stats · `F2` noclip · `F3` wireframe · `F4` collision volumes · `F6` post-FX off
· `F7` light power · `F8` screenshot · `F10` diagnostics bar.

## The run

1. **Medical bay** — you come round beside an open cryo pod. Read the terminal: it gives you the
   medical card and unseals the airlock.
2. **Maintenance corridor** — lamps stutter, a pipe is screaming. Turn the bulkhead bypass valve.
3. **Observation tunnel** — *this* is where the game shows you what it is. The lights die, something
   roars through the hull, the emergency reds come up, and an eye the size of the tunnel opens behind
   the glass. It tracks you. It leaves. It comes back and hits the station.
4. **Generator hall** — three valves, then the console. Power returns, the security door unseals, the
   clock starts: the hull is breached and the station is flooding.
5. **Security control** — the security card is on the desk, the console unseals the pod bay.
6. **Escape pod bay** — the engineer's card is by the console. Three cards arm the pod. Launch.

Fail state: the 4-minute flood countdown after the impact. Win state: the pod.

## How it is built

```
src/core/       math, collision, settings/presets, input map, diagnostics + fatal-error screen
src/render/     procedural canvas textures + material set, PMREM environment, ocean volume, post-FX
src/world/      geometry builder (merges static geometry into one mesh per material), 6 rooms,
                the eye shader, particles (dust / steam / sparks / leaks / lens droplets)
src/player/     first-person controller: collision, head bob, stamina, battery, flashlight + light cone
src/audio/      procedural Web Audio: bed, hum, footsteps, drips, alarm, roar, impact, leak, breathing
src/ui/         DOM binding for the whole shell, settings drawer, HUD, screens
src/game.js     the orchestrator: objectives, doors, the horror timeline, flooding, win/lose
```

**Collision** is not a physics engine. The station is a set of walkable rectangles plus a small list of
solid props; `resolveMove()` tries each axis separately so you slide along walls instead of sticking.
Doors own their own rectangle — a sealed door is literally a hole in the walkable set.

**The eye** is one shader on one sphere: sclera with fbm veins, radial iris fibres, a pupil drawn in
tangent space so it can be offset by a uniform. Tracking is `uPupil = f(player world position)` — no
geometry, no CPU work. Behind it sits a second sphere with its own shader for the mass of the thing.

**Post** is a bloom pass plus one custom grade pass (lift, saturation, cool shadows, vignette, grain,
chromatic aberration, impact flash) and an output pass. Presets scale render scale, shadow size,
particles, bloom and whether post runs at all.

**Testing**: `npm test` stubs the DOM, builds the real materials and the real level in Node, lints every
shader's uniforms against its material, checks every DOM id is wired, and walks the entire station with
the real collision resolver to prove the route is playable. It cannot see the picture — that part is on
your GPU.
