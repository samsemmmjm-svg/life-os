# Dragon Ball Pixel Warriors

A pixel-art 1v1 fighting game inspired by *Dragon Ball Power Warriors*.
Everything here is generated from code — no borrowed art assets.

## Play

**Easiest way — one file, no server:** download
`game/DRAGON_BALL_PIXEL_WARRIORS.html` and double-click it. Every sprite,
sound and stage is embedded inside that single file (245 KB), so it runs
straight from your desktop or phone, even offline.

Regenerate it after changing the art or code:

```bash
python3 build_single_file.py
```

**Or serve the folder:**

```bash
cd game && python3 -m http.server 8123
```

Then open <http://localhost:8123>. The game is plain HTML/JS, no build step.

## Controls

| Action | Player 1 | Player 2 (Versus) |
| --- | --- | --- |
| Move | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Block / charge KI | `S` | `↓` |
| Punch (3-hit combo) | `J` | `1` |
| Kick | `K` | `2` |
| KI blast | `L` | `3` |
| Special move (Kamehameha / Galick Gun) | `U` | `4` |
| Super Saiyan | `I` | `5` |
| Pause | `Esc` / `P` | |
| Music on/off | `M` | |

On phones a D-pad and buttons appear automatically.

## Modes

* **Arcade** – five opponents in a row, each one tougher (and transforming).
* **Versus** – two players on one keyboard.
* **Survival** – endless opponents, health carries over between fights.
* **Training** – infinite health to practise combos and supers.
* **Boss Rush** – a Super Saiyan opponent that starts transformed.

## Characters

* **Goku** – orange gi, spiky hair, teal eyes as Super Saiyan. Special: *Kamehameha*.
* **Vegeta** – white Saiyan armour, widow's-peak flame hair. Special: *Galick Gun*.

Both have idle / walk / jump / block / punch / kick / charge / hurt / KO /
Super Saiyan animations, a golden flame aura, and a 190-damage screen-filling beam.

## Regenerating the art

The sprites, effects and stages are drawn by Python scripts in the repo root:

```bash
pip install --break-system-packages pillow
python3 sprite_gen.py      # sprite previews -> preview/
python3 export_sprites.py  # game-ready frames -> game/assets/
python3 effects.py         # beams, aura, explosions, ki blasts
python3 stages.py          # four 640x360 stage backgrounds
```

`game/js/assets_manifest.js` maps the exported frames to animation states.

## Headless checks

```bash
cd game
node test_harness.cjs      # boots every scene and plays a full fight
node screenshot.cjs        # renders PNG screenshots (needs @napi-rs/canvas)
```
