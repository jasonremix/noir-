#!/usr/bin/env python3
"""Fuellt die Daten der Mitlese-Seite (page/index.html) aus Songtext.md, arrangement.json,
den Akkorden/der Melodie aus render_beat.py und der Wellenform des Masters."""
import json
import re
import sys
import warnings
from pathlib import Path

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
import render_beat as rb  # noqa: E402

arr = json.loads((ROOT / 'arrangement.json').read_text())
md = (ROOT / 'Songtext.md').read_text().split('\n---\n')[1]

# --- Text: Abschnitte, Regieanweisungen, Zeilen
secs = []
for line in md.splitlines():
    s = line.strip()
    h = re.match(r'### \[(.+?)\]', s)
    if h:
        secs.append(dict(name=h.group(1), note='', lines=[]))
    elif not s or not secs:
        continue
    elif re.fullmatch(r'\*[^*]+\*', s):
        secs[-1]['note'] = s.strip('*')
    else:
        d = re.match(r'\*\((.+?)\)\*\s*(.*)', s)
        secs[-1]['lines'].append(dict(dir=f'({d.group(1)})', text=d.group(2)) if d else dict(dir='', text=s))
assert [s['name'] for s in secs] == [s['name'] for s in arr['sections']], 'Abschnitte passen nicht'

bar = arr['bar_seconds']
end_chord = arr['sections'][-1]['end']
for s, a in zip(secs, arr['sections']):
    s.update(mode=a['mode'], start=a['start'], end=a['end'], bars=a['bars'])
    for i, ln in enumerate(s['lines']):
        ln['t'] = round(a['start'] + i * bar, 3)
    if a['mode'] == 'outro':
        s['lines'][-1]['t'] = end_chord      # letzte Zeile auf den Schlussakkord

# --- Wellenform (Peaks, 0..100)
with warnings.catch_warnings():
    warnings.simplefilter('ignore')
    sr, x = wavfile.read(ROOT / 'exports' / f'{rb.NAME}.wav')
x = np.abs(x.astype(np.float32)).max(axis=1)
nb = 900
pk = np.array([c.max() for c in np.array_split(x, nb)])
pk = np.sqrt(pk / pk.max())
peaks = [int(round(v * 100)) for v in pk]

# --- Akkorde und Melodie fuer die Tastatur-Anzeige
def pretty(name):
    for a, b in (('Db', 'D♭'), ('Ab', 'A♭'), ('Eb', 'E♭'), ('Bb', 'B♭'), ('b9', '♭9')):
        name = name.replace(a, b)
    return name


loop = [dict(b=c[0], len=c[1], name=pretty(c[2]), notes=[rb.m(n) for n in c[5]], bass=rb.m(c[3]))
        for c in rb.LOOP]
mel = []
for sec in rb.SECS:
    for ph in range(sec['bars'] // 4):
        P = sec['start_beat'] + 16 * ph
        if sec['mode'] in ('intro', 'bridge'):
            src = rb.MEL_Q
        elif sec['mode'] in ('hook', 'hook3'):
            src = rb.MEL_Q if ph % 2 == 0 else rb.MEL_A
        elif sec['mode'] == 'outro':
            src = rb.MEL_A
        else:
            continue
        for (b, d, n, _) in src:
            mel.append([round((P + b) * rb.BEAT, 3), round(d * rb.BEAT, 3), rb.m(n)])

data = dict(duration=arr['duration'], bar=bar, beat=bar / 4, bars=sum(s['bars'] for s in arr['sections']),
            endChord=end_chord, sections=secs, peaks=peaks, loop=loop, mel=mel,
            final=dict(name='Fm', notes=[rb.m(n) for n in ['F3', 'Ab3', 'C4', 'F4', 'Ab4']]))

page = HERE / 'index.html'
html = page.read_text()
blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
html = re.sub(r'(<script id="data" type="application/json">).*?(</script>)',
              lambda mm: mm.group(1) + blob + mm.group(2), html, flags=re.S)
page.write_text(html)
print(f'{page}: {len(secs)} Abschnitte, {sum(len(s["lines"]) for s in secs)} Zeilen, {len(mel)} Melodietöne')
