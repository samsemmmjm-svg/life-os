#!/usr/bin/env python3
"""
يبني النسخة المعلّقة صوتيًا: تعليق عربي واحد، وكل مشهد يمتد بقدر جملته.

    python3 promo/build_vo.py

المدخلات: promo/vo/01..06.mp3 (تعليق مُولَّد مسبقًا)
المخرجات: promo/trailer-vo.mp4 (صوت + صورة، المدة تتبع الكلام)
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg

HERE = Path(__file__).resolve().parent
VO = HERE / 'vo'
FF = imageio_ffmpeg.get_ffmpeg_exe()

# فجوة قبل كل جملة، وبعدها — تنفّس بين المشاهد لا فراغ ميت
LEAD = [0.85, 0.22, 0.22, 0.22, 0.22, 0.22]
TAIL = [0.22, 0.22, 0.22, 0.22, 0.22, 1.60]


def run(args, **kw):
    return subprocess.run([FF, '-y', '-hide_banner', '-loglevel', 'error', *args], check=True, **kw)


def duration(path: Path) -> float:
    out = subprocess.run([FF, '-hide_banner', '-i', str(path)], capture_output=True, text=True).stderr
    m = re.search(r'Duration: (\d+):(\d+):(\d+\.\d+)', out)
    h, mi, s = m.groups()
    return round(int(h) * 3600 + int(mi) * 60 + float(s), 3)


def trim(src: Path, dst: Path) -> float:
    """يقصّ الصمت الطرفي لتبدأ الجملة فورًا — الإيقاع أهم من التنفّس الزائد."""
    # الصمت يُقصّ من الطرفين فقط: areverse مرة أخرى لقصّ الذيل
    run(['-i', str(src), '-af',
         'silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB,'
         'areverse,silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB,areverse,'
         'loudnorm=I=-16:TP=-1.5:LRA=11',
         '-ar', '44100', '-ac', '1', '-c:a', 'pcm_s16le', str(dst)])
    return duration(dst)


def main():
    clips = sorted(VO.glob('0*.mp3'))
    if len(clips) != 6:
        sys.exit(f'expected 6 narration clips, found {len(clips)}')
    trimmed = []
    for clip in clips:
        wav = clip.with_suffix('.wav')
        d = trim(clip, wav)
        trimmed.append((wav, d))
        print(f'{clip.name}: {d:.2f}s')

    beats = [LEAD[i] + d + TAIL[i] for i, (_, d) in enumerate(trimmed)]
    total = sum(beats)
    starts = []
    t = 0.0
    for i, b in enumerate(beats):
        starts.append(t + LEAD[i])
        t += b
    print('beats', [round(b, 2) for b in beats], 'total', round(total, 2))

    # 1) الفيديو بمدة المشاهد الجديدة
    sys.path.insert(0, str(HERE))
    import render as R
    R.configure(beats)
    silent = VO / 'silent.mp4'
    R.video(out=silent, quiet=True)
    print('silent video', round(duration(silent), 2), 's')

    # 2) المسار الصوتي: كل جملة في موضعها
    inputs = []
    for wav, _ in trimmed:
        inputs += ['-i', str(wav)]
    filters = []
    for i, start in enumerate(starts):
        ms = int(round(start * 1000))
        filters.append(f'[{i}:a]adelay={ms}|{ms},apad[a{i}]')
    mix = ''.join(f'[a{i}]' for i in range(len(trimmed)))
    graph = ';'.join(filters) + f';{mix}amix=inputs={len(trimmed)}:duration=longest:normalize=0[mix]'
    graph += f';[mix]atrim=0:{total:.3f},asetpts=N/SR/TB[aout]'
    audio = VO / 'narration-mix.wav'
    run([*inputs, '-filter_complex', graph, '-map', '[aout]', '-ar', '44100', '-ac', '1', str(audio)])
    print('audio mix', round(duration(audio), 2), 's')

    # 3) الدمج
    out = HERE / 'trailer-vo.mp4'
    run(['-i', str(silent), '-i', str(audio), '-map', '0:v', '-map', '1:a',
         '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', str(out)])
    print('final', out, f'{out.stat().st_size / 1e6:.2f} MB', round(duration(out), 2), 's')

    json.dump({'beats': beats, 'starts': starts, 'total': total},
              open(VO / 'timeline.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
