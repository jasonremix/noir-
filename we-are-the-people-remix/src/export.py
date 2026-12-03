"""Export: full MP3 (320 kbps, tagged), 60 s TikTok preview (MP3 + 9:16 MP4).

Usage: python export.py <out_dir> "<artist credit>"
"""
import json, os, subprocess, sys
import numpy as np
import soundfile as sf
from dsp import SR, fade, lufs, limiter, save, db

OUT, CREDIT = sys.argv[1], sys.argv[2]
FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'heldenzeit-teaser', 'fonts')
TITLE = f'We Are The People ({CREDIT} Remix)'
BASE = f'We_Are_The_People_{CREDIT.replace(" ", "_")}_Remix'


def run(cmd):
    subprocess.run(cmd, check=True)


def mp3(src, dst, title):
    run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '44100',
         '-id3v2_version', '3', '-metadata', f'title={title}', '-metadata', 'artist=Empire of the Sun',
         '-metadata', f'album_artist={CREDIT}', '-metadata', 'genre=Uptempo Hardcore',
         '-metadata', f'comment=Unofficial festival remix (bootleg) – {CREDIT} – 210 BPM',
         '-metadata', 'date=2026', dst])


tl = json.load(open(os.path.join(OUT, 'timeline.json')))
y, sr = sf.read(os.path.join(OUT, 'master.wav'), dtype='float64')
assert sr == SR

# ---- full track
full = os.path.join(OUT, f'{BASE}.mp3')
mp3(os.path.join(OUT, 'master.wav'), full, TITLE)

# ---- 60 s preview, cut on the bar grid
a = int(tl['preview']['start_bar'] * tl['bar_s'] * SR)
L = int(tl['preview']['seconds'] * SR)
pv = fade(y[a:a + L].copy(), 0.02, 2.0, 'cos')
pv_wav = os.path.join(OUT, 'preview.wav')
save(pv_wav, pv, subtype='PCM_24')
pv_mp3 = os.path.join(OUT, f'{BASE}_TikTok_Preview_60s.mp3')
mp3(pv_wav, pv_mp3, TITLE + ' – Preview')

# ---- 9:16 video for TikTok: stage-light plate, title, live lyric captions, audio-reactive spectrum
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import config as C
from video_bg import plate

W, H = 1080, 1920
disp = os.path.join(FONTS, 'display-italic.ttf')
ui = os.path.join(FONTS, 'ui-semibold.otf')
bar_s = tl['bar_s']
p0 = tl['preview']['start_bar'] * bar_s
dur = tl['preview']['seconds']
vid = os.path.join(OUT, f'{BASE}_TikTok_Preview_60s.mp4')
bg = os.path.join(OUT, 'bg.png')
plate(bg)
F = (C.BPM / 2) / C.ORIG_BPM


def esc(s):
    return s.replace('\\', '\\\\').replace(':', r'\:').replace("'", "\u2019").replace(',', r'\,')


caps = []
for (rb, ob, lines) in C.CAPTIONS:
    for (a, e, text) in lines:
        t0 = rb * bar_s + a / F - p0
        t1 = rb * bar_s + e / F - p0
        if t1 > 0 and t0 < dur:
            caps.append((max(t0, 0), min(t1, dur), text))
drop_t = 64 * bar_s - p0
txt = []
txt.append(f"drawtext=fontfile='{ui}':text='EMPIRE OF THE SUN':fontsize=44:fontcolor=0xF2F0EC@0.85:"
           f"x=(w-text_w)/2:y=290")
txt.append(f"drawtext=fontfile='{disp}':text='We Are':fontsize=170:fontcolor=0xF2F0EC:x=(w-text_w)/2:y=360"
           f":shadowcolor=black@0.5:shadowx=0:shadowy=6")
txt.append(f"drawtext=fontfile='{disp}':text='The People':fontsize=170:fontcolor=0xF2F0EC:x=(w-text_w)/2:y=545"
           f":shadowcolor=black@0.5:shadowx=0:shadowy=6")
txt.append(f"drawtext=fontfile='{ui}':text='{esc(CREDIT.upper())} REMIX  ·  UPTEMPO  ·  210 BPM':fontsize=40:"
           f"fontcolor=0xF2F0EC@0.92:x=(w-text_w)/2:y=770")
txt.append(f"drawtext=fontfile='{ui}':text='2010 IS BACK':fontsize=72:fontcolor=0xFFC86B:x=(w-text_w)/2:y=860:"
           f"enable='gte(t,{drop_t:.3f})':shadowcolor=black@0.6:shadowx=0:shadowy=4")
for (t0, t1, text) in caps:
    txt.append(f"drawtext=fontfile='{ui}':text='{esc(text)}':fontsize=62:fontcolor=white:x=(w-text_w)/2:y=1110:"
               f"box=1:boxcolor=black@0.35:boxborderw=22:enable='between(t,{t0:.3f},{t1:.3f})'")
fc = (f"[0:v]scale={W}:{H},format=rgba[bg];"
      f"[1:a]showfreqs=s={W}x260:mode=bar:ascale=sqrt:fscale=log:win_size=2048:averaging=2:colors=0xFFE2B8,"
      f"format=rgba,colorchannelmixer=aa=0.6[sp];"
      f"[bg][sp]overlay=0:{H - 430 - 260 - 40}[v1];"
      f"color=c=white:s={W}x{H}:r=30,format=rgba,"
      f"fade=t=in:st={drop_t - 0.02:.3f}:d=0.02:alpha=1,fade=t=out:st={drop_t:.3f}:d=0.7:alpha=1[fl];"
      f"[v1][fl]overlay=0:0:shortest=1[v2];"
      f"[v2]{','.join(txt)},fade=t=in:st=0:d=0.3,fade=t=out:st={dur - 1.2:.2f}:d=1.2,format=yuv420p[v]")
run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-framerate', '30', '-i', bg, '-i', pv_wav,
     '-filter_complex', fc, '-map', '[v]', '-map', '1:a', '-t', str(dur), '-r', '30',
     '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-af', 'volume=-2.5dB', '-c:a', 'aac', '-b:a', '256k',
     '-movflags', '+faststart', vid])

for p in (full, pv_mp3, vid):
    d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,bit_rate', '-of',
                        'default=nw=1', p], capture_output=True, text=True).stdout.replace('\n', ' ')
    print(os.path.basename(p), d)
print('preview LUFS %.1f' % lufs(pv))
