#!/usr/bin/env python3
"""Export every frame of every character/form into game/assets/ + a manifest."""
import os, json
from sprite_gen import draw_goku, draw_vegeta, Grid, PAL

OUT = 'game/assets'
os.makedirs(OUT, exist_ok=True)

FRAMES = {
    'idle':   [('idle', 0), ('idle', 1)],
    'walk':   [('walk', 0), ('walk', 1)],
    'punch':  [('punch', 0)],
    'kick':   [('kick', 0)],
    'charge': [('charge', 0)],
    'special':[('kamehameha', 0)],
    'jump':   [('jump', 0)],
    'block':  [('block', 0)],
    'hurt':   [('hurt', 0)],
    'ko':     [('ko', 0)],
}

manifest = {}
for who, fn, special_pose in (('goku', draw_goku, 'kamehameha'), ('vegeta', draw_vegeta, 'galick')):
    manifest[who] = {}
    for form, ssj in (('base', False), ('ssj', True)):
        manifest[who][form] = {}
        for state, frames in FRAMES.items():
            paths = []
            for i, (pose, f) in enumerate(frames):
                p = pose
                if state == 'special':
                    p = special_pose
                elif pose.startswith('walk'):
                    p = 'walk'
                grid = fn(p, ssj=ssj, frame=f)
                name = f'{who}_{form}_{state}_{i}.png'
                grid.image(1).save(os.path.join(OUT, name))
                paths.append(name)
            manifest[who][form][state] = paths

json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)
print(json.dumps(manifest, indent=1)[:400])
