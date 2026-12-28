"""scene.json + vo/*.mp3  ->  MP4 (+ SRT). Deterministic frames, loudness-normalised mix."""
import argparse, json, os, subprocess, sys, wave
import numpy as np
import imageio_ffmpeg
sys.path.insert(0, "src")
from engine import Studio, load_scene, W, H
import audio as A

FF = imageio_ffmpeg.get_ffmpeg_exe()


def probe(path):
    out = subprocess.run([FF, "-i", path], capture_output=True, text=True).stderr
    for line in out.splitlines():
        if "Duration:" in line:
            h, m, s = line.split("Duration:")[1].split(",")[0].strip().split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    raise RuntimeError("no duration " + path)


def decode(path, sr=A.SR):
    tmp = path + ".tmp.wav"
    subprocess.run([FF, "-y", "-i", path, "-ac", "1", "-ar", str(sr), tmp],
                   capture_output=True, check=True)
    with wave.open(tmp, "rb") as w:
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    os.remove(tmp)
    return data


def retime(scene, fps, vo_dir="."):
    for s in scene["shots"]:
        if not s.get("vo"):
            continue
        dur = probe(os.path.join(vo_dir, s["vo"])) + 0.70
        s["dur"] = max(2.6, round(dur * fps) / fps)
    return scene


def write_srt(scene, path):
    def ts(x):
        h = int(x // 3600); m = int(x % 3600 // 60); s = int(x % 60); ms = int((x - int(x)) * 1000)
        return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"
    out = []
    for i, s in enumerate(scene["shots"], 1):
        out.append(f"{i}\n{ts(s['start'] + 0.12)} --> {ts(s['start'] + s['dur'] - 0.18)}\n{s.get('vo_line','')}\n")
    open(path, "w", encoding="utf-8").write("\n".join(out))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("scene")
    ap.add_argument("--out", default="out/film.mp4")
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--crf", type=int, default=18)
    ap.add_argument("--preview", action="store_true", help="half duration, crf 26")
    args = ap.parse_args()

    scene = load_scene(args.scene)
    scene = retime(scene, args.fps)
    st = Studio(scene, "fonts")
    total = st.total
    if args.preview:
        scene = dict(scene, shots=scene["shots"][:3])
        st = Studio(scene, "fonts")
        total = st.total

    print(f"[build] {len(scene['shots'])} shots · {total:.2f}s · {args.fps} fps · {W}x{H}")

    # ── audio bed + vo
    starts = [s["start"] for s in scene["shots"]]
    bed = A.build_bed(total, starts)
    vo_data, vo_off = [], []
    for s in scene["shots"]:
        if not s.get("vo"):
            continue
        p = os.path.join(".", s["vo"])
        if os.path.exists(p):
            vo_data.append(decode(p))
            vo_off.append(s["start"] + 0.30)
    vo = A.place(vo_data, vo_off, total)
    mix = A.mix(bed, vo)
    with wave.open("out/_mix.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(A.SR)
        w.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())

    # ── frames -> ffmpeg
    os.makedirs("out", exist_ok=True)
    cmd = [FF, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(args.fps),
           "-i", "-", "-i", "out/_mix.wav",
           "-af", "loudnorm=I=-18:TP=-1.5:LRA=11",
           "-c:v", "libx264", "-preset", "medium", "-crf", str(args.crf),
           "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", args.out]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    frames = int(round(total * args.fps))
    import time
    t0 = time.time()
    for i in range(frames):
        proc.stdin.write(st.render(i / args.fps).tobytes())
        if i % 120 == 0:
            el = time.time() - t0
            print(f"  frame {i:5d}/{frames}  {el:5.1f}s  {i/max(el,1e-6):4.1f} fps", flush=True)
    proc.stdin.close()
    proc.wait()
    write_srt(scene, args.out.replace(".mp4", ".srt"))
    size = os.path.getsize(args.out) / 1e6
    print(f"[build] done {args.out}  {size:.1f} MB  {frames} frames in {time.time()-t0:.0f}s")


if __name__ == "__main__":
    main()
