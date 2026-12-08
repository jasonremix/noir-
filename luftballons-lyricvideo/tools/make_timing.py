# Writes timing.json from the aligned lyrics: word times, word lengths and story anchors, but no song text.
# The only words kept as text are the title words ("99", "Luftballon(s)"). Everything else becomes a
# placeholder of the same length, so the film stays in sync without reproducing the lyrics.
# A licensed lyrics sheet, aligned with align.py into lyrics_licensed.json, puts the real words back (film.js).
#   python3 tools/make_timing.py            (from luftballons-lyricvideo/)
import json, re, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = root / (sys.argv[1] if len(sys.argv) > 1 else 'lyrics.json')
d = json.loads(src.read_text())
TITLE = re.compile(r'^(99|Luftballons?)$')

def clean(w):
    return re.sub(r"[^\w]", '', w)

lines = []
for l in d['lines']:
    words = []
    for w in l['words']:
        c = clean(w['w'])
        words.append({'t0': round(w['t0'], 3), 't1': round(w['t1'], 3), 'n': max(1, len(c)),
                      'key': c if TITLE.match(c) else None})
    lines.append({'t0': round(l['t0'], 3), 't1': round(l['t1'], 3), 'section': l.get('section'), 'words': words})

# story anchors: the sung word each visual event waits for (line index, pattern) -> seconds
ANCH = {'rise1': (2, 'ballon'), 'rise2': (6, 'ballon'), 'unknown': (10, 'ufo'), 'zone': (11, 'general'),
        'jets': (12, 'flieger'), 'warn': (13, 'alarm'), 'back': (15, 'ballon'), 'crack': (29, 'tr.mmer'),
        'found': (30, 'ballon')}
anchors = {}
for k, (li, pat) in ANCH.items():
    ws = d['lines'][li]['words']
    m = next((w for w in ws if re.search(pat, w['w'], re.I)), ws[0])
    anchors[k] = round(m['t0'], 3)

out = root / 'timing.json'
out.write_text(json.dumps({'lines': lines, 'anchors': anchors}, ensure_ascii=False))
print(f'{out.name}: {len(lines)} lines, {sum(len(l["words"]) for l in lines)} words, '
      f'{sum(1 for l in lines for w in l["words"] if w["key"])} title words, anchors {list(anchors)}')
