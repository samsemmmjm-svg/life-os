"""CPU preview of the hero vehicle (no GPU available in this environment).
Painter's algorithm + flat shading, matplotlib. Used to sanity-check silhouette
and proportions before the developer sends real in-browser screenshots."""
import json, math, sys
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

tris = json.load(open('/tmp/vehicle.json'))
V = np.array([[t['a'], t['b'], t['c']] for t in tris])          # (n,3,3)
C = np.array([t['col'] for t in tris])
add = np.array([t['additive'] for t in tris])
alpha = np.array([t['alpha'] for t in tris])

L1 = np.array([-0.5, 0.75, 0.45]); L1 /= np.linalg.norm(L1)
L2 = np.array([0.6, 0.35, -0.7]);  L2 /= np.linalg.norm(L2)

n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0])
n /= (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
shade = np.abs(n @ L1) * 0.72 + np.abs(n @ L2) * 0.28
shade = np.clip(0.22 + shade * 0.95, 0.05, 1.35)

def render(yaw_deg, pitch_deg, path, title, size=7.4, gain=3.4):
    """Orbit camera around the car. yaw 0 = behind (+Z), 90 = right side (+X)."""
    y, pt = math.radians(yaw_deg), math.radians(pitch_deg)
    cam_dir = np.array([math.sin(y) * math.cos(pt), math.sin(pt), math.cos(y) * math.cos(pt)])
    cam_dir /= np.linalg.norm(cam_dir)
    fwd = -cam_dir                                   # look at the origin
    right = np.cross([0.0, 1.0, 0.0], fwd)
    if np.linalg.norm(right) < 1e-6:
        right = np.array([1.0, 0.0, 0.0])
    right /= np.linalg.norm(right)
    up = np.cross(fwd, right)

    depth = (V @ fwd).mean(axis=1)
    x = V @ right
    yv = V @ up
    order = np.argsort(depth)

    fig = plt.figure(figsize=(size, size * 0.62), facecolor='#05070d')
    ax = fig.add_subplot(111, facecolor='#05070d')
    fig.subplots_adjust(0, 0, 1, 1)

    base = np.clip(C[order] * shade[order][:, None] * gain, 0, 1)
    av = np.clip(alpha[order] * 0.95, 0.08, 1.0)
    cols = [(float(r), float(g), float(b), float(a)) for (r, g, b), a in zip(base, av)]
    xs, ys = x[order].T, yv[order].T
    polys = [[(float(xs[k, i]), float(ys[k, i])) for k in range(3)] for i in range(xs.shape[1])]
    from matplotlib.collections import PolyCollection
    ax.add_collection(PolyCollection(polys, facecolors=cols,
                                     edgecolors=(0, 0, 0, 0.18), linewidths=0.12))

    span = max(np.abs(x).max(), np.abs(yv).max()) * 1.06
    ax.set_xlim(-span, span)
    ax.set_ylim(-span * 0.62, span * 0.62)
    ax.set_aspect('equal')
    ax.axis('off')
    ax.set_title(title, color='#7f92b0', fontsize=9, pad=8)
    fig.savefig(path, dpi=110, facecolor='#05070d')
    plt.close(fig)

render(28,  9,  '/home/user/life-os/gravity-zero/docs/preview-rear.png',  'REAR 3/4  — chase camera view')
render(200, 10, '/home/user/life-os/gravity-zero/docs/preview-front.png', 'FRONT 3/4')
render(90,  3,  '/home/user/life-os/gravity-zero/docs/preview-side.png',  'SIDE PROFILE')
render(40, 62,  '/home/user/life-os/gravity-zero/docs/preview-top.png',   'TOP DOWN')
print('previews written')
