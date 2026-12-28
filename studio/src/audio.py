"""Synthesized score + VO placement. No samples, no libraries beyond numpy."""
import numpy as np

SR = 48000


def _lp(x, cutoff, sr=SR):
    """One-pole low-pass."""
    a = np.exp(-2 * np.pi * cutoff / sr)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(x.size):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def _lp_fast(x, cutoff, sr=SR):
    """FFT brick-ish low-pass, fast for long buffers."""
    n = x.size
    X = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    X *= 1 / (1 + (freqs / cutoff) ** 4)
    return np.fft.irfft(X, n)


def build_bed(total, shot_starts, sr=SR):
    n = int(total * sr)
    t = np.arange(n) / sr
    rng = np.random.default_rng(7)

    drone = (np.sin(2 * np.pi * 55 * t) * 0.5 + np.sin(2 * np.pi * 82.5 * t + 0.7) * 0.22)
    lfo = 0.72 + 0.28 * np.sin(2 * np.pi * 0.06 * t)
    drone *= lfo

    noise = _lp_fast(rng.normal(0, 1, n), 320)
    noise /= max(1e-6, np.abs(noise).max())
    swell = 0.35 + 0.65 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.033 * t - 1.1))
    bed = drone * 0.32 + noise * 0.16 * swell

    # heartbeat-ish pulse, 52 BPM
    beat = 52 / 60
    for k in range(int(total / beat) + 1):
        s = int(k * beat * sr)
        if s >= n:
            break
        L = int(0.16 * sr)
        if s + L >= n:
            break
        env = np.exp(-np.linspace(0, 14, L))
        tone = np.sin(2 * np.pi * 48 * np.arange(L) / sr) * env * 0.10
        bed[s:s + L] += tone

    # transitions: riser before + impact on each shot
    for st in shot_starts[1:]:
        s = int((st - 0.55) * sr)
        L = int(0.55 * sr)
        if 0 <= s and s + L < n:
            f = np.linspace(240, 2400, L)
            sweep = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.linspace(0, 1, L) ** 2 * 0.05
            bed[s:s + L] += sweep
        s2 = int(st * sr)
        L2 = int(0.5 * sr)
        if s2 + L2 < n:
            env = np.exp(-np.linspace(0, 9, L2))
            hit = (np.sin(2 * np.pi * 62 * np.arange(L2) / sr) * 0.5 +
                   np.sin(2 * np.pi * 41 * np.arange(L2) / sr) * 0.4) * env * 0.22
            bed[s2:s2 + L2] += hit
            click = _lp_fast(rng.normal(0, 1, L2), 5200) * env[:L2] * 0.03
            bed[s2:s2 + L2] += click

    # final tail fade
    fade = int(1.2 * sr)
    bed[-fade:] *= np.linspace(1, 0, fade)
    peak = np.abs(bed).max() or 1
    return bed / peak * 0.5


def place(vo_wavs, offsets, total, sr=SR):
    n = int(total * sr)
    out = np.zeros(n, dtype=np.float32)
    for (data, off) in zip(vo_wavs, offsets):
        s = int(off * sr)
        e = min(n, s + data.size)
        if s < n:
            out[s:e] += data[:e - s]
    return out


def mix(bed, vo, vo_gain=1.0, bed_gain=0.30):
    n = min(bed.size, vo.size)
    out = bed[:n] * bed_gain + vo[:n] * vo_gain
    peak = np.abs(out).max() or 1
    if peak > 0.97:
        out = out / peak * 0.97
    return out
