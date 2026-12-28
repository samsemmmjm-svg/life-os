import sys, time
sys.path.insert(0, 'src')
from engine import Studio, load_scene

scene = load_scene(sys.argv[1] if len(sys.argv) > 1 else 'scripts/scene_net.json')
st = Studio(scene, 'fonts')
print(f'total {st.total:.2f}s, {len(st.shots)} shots')
times = [float(x) for x in (sys.argv[2].split(',') if len(sys.argv) > 2 else ['2', '9', '16', '25', '45', '56'])]
for t in times:
    t1 = time.time()
    img = st.render(t)
    img.save(f'out/still_{t:05.1f}.png')
    print(f't={t:5.1f} -> out/still_{t:05.1f}.png  ({(time.time()-t1)*1000:.0f} ms/frame)')
