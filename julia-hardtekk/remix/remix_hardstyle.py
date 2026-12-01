"""Julia ruf mich an! (Jason Remix) - Hardstyle, 150 bpm, F# major.

Same arrangement idea as remix.py (the hardtekk version), rebuilt as hardstyle: the original's
separated vocal stretched 118 -> 150 bpm (+2 semitones, src/hardstyle/vocals_st150.wav), a
euphoric hardstyle kick whose distorted tail is tuned to each chord root (the kick is the bass),
reverse-bass verses, screech calls in the drops and the supersaw lead in the climax.

Run:  python remix_hardstyle.py  -> src/hardstyle/remix_master.wav (full), src/hardstyle/remix_stems/*.wav
The grid: bar N of the remix starts at N * BAR seconds. Original bar k (downbeat 1.1205 s, 118 bpm)
lands on remix bar k + 4 up to the bridge, k + 6 from the final chorus on.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
import hardsynth as hs  # noqa: E402
from hardsynth import SR, ns  # noqa: E402

HERE = Path(__file__).parent
SRC = HERE / "src" / "hardstyle"

BPM = 150.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
S16 = BEAT / 4
R = 150.0 / 118.0                     # time-stretch ratio
LAG = 0.0058                          # measured rubberband latency (s)
ORIG = json.load(open(HERE / "orig_bars.json"))
ORIG_DB = ORIG["downbeat_t"]          # original bar 0 (s)
ORIG_BAR = 4 * 60.0 / ORIG["bpm"]
NBARS = 105
TAIL = 4.0
N_TOTAL = ns(NBARS * BAR + TAIL)


def T(bar, beat=0.0, s16=0.0):
    return bar * BAR + beat * BEAT + s16 * S16


def orig_to_new(t_orig, offset_bars):
    """Time in the remix of an original-time instant, for a segment placed with offset_bars."""
    return (t_orig - ORIG_DB) / R + offset_bars * BAR


# ------------------------------------------------------------------ arrangement
SECTIONS = [
    ("intro", 0, 4), ("intro_vox", 4, 8), ("verse", 8, 16), ("build", 16, 20), ("gap", 20, 21),
    ("drop", 21, 33), ("drop_lead", 33, 37), ("phone", 37, 43), ("verse_hs", 43, 51),
    ("build", 51, 55), ("gap", 55, 56), ("drop", 56, 68), ("drop_lead", 68, 72),
    ("bridge", 72, 78), ("bridge_build", 78, 82), ("julia", 82, 84), ("climax", 84, 96),
    ("post", 96, 100), ("stop", 100, 101), ("outro", 101, 105),
]


def section_of(bar):
    for name, a, b in SECTIONS:
        if a <= bar < b:
            return name, a, b
    return "end", NBARS, NBARS


# ------------------------------------------------------------------ harmony (remix key F# major)
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def tr(ch, semis=2):
    if ch is None:
        return None
    minor = ch.endswith("m")
    root = ch[:-1] if minor else ch
    return NAMES[(NOTE[root] + semis) % 12] + ("m" if minor else "")


def orig_chords(k):
    """Chords (half bar 1, half bar 2) of original bar k, cleaned, in E major."""
    verse = [("E", "E"), ("G#", "G#"), ("C#m", "C#m"), ("A", "B")]
    pre = [("A", "A"), ("B", "B"), ("A", "A"), ("B", "B")]
    bridge = {68: ("A", "A"), 69: ("B", "B"), 70: ("B", "C#m"), 71: ("B", "A"), 72: ("A", "A"),
              73: ("A", "B"), 74: ("B", "C#m"), 75: ("B", "A"), 76: ("A", "A"), 77: ("B", "B")}

    def chorus(off):
        if off == 0:
            return ("E", "E")
        if off == 1:
            return ("G#", "C#m")
        return ("E", "G#") if off % 2 == 0 else ("C#m", "A")

    if 4 <= k <= 11:
        return verse[(k - 4) % 4]
    if 39 <= k <= 46:
        return verse[(k - 39) % 4]
    if 12 <= k <= 15:
        return pre[k - 12]
    if 47 <= k <= 50:
        return pre[k - 47]
    if 17 <= k <= 32:
        return chorus(k - 17)
    if 52 <= k <= 67:
        return chorus(k - 52)
    if 78 <= k <= 89:
        return chorus(k - 78)
    if k in bridge:
        return bridge[k]
    return None


CYCLE = [("F#", "A#"), ("D#m", "B")]


def chords_new(N):
    name, a, b = section_of(N)
    if name in ("intro", "post", "outro"):
        return CYCLE[(N - a) % 2]
    if name == "julia":
        return ("B", "B") if N == 82 else ("C#", "C#")
    if name == "stop":
        return ("F#", "F#")
    k = N - 4 if N < 82 else N - 6
    c = orig_chords(k)
    return None if c is None else (tr(c[0]), tr(c[1]))


def chord_at(t):
    N = int(t // BAR)
    c = chords_new(N)
    if c is None:
        return None
    return c[0] if (t - N * BAR) < 2 * BEAT else c[1]


def triad(ch):
    minor = ch.endswith("m")
    r = NOTE[ch[:-1] if minor else ch]
    return r, [0, 3 if minor else 4, 7]


def voicing(ch, center=66):
    r, iv = triad(ch)
    pcs = [(r + i) % 12 for i in iv]
    best = None
    for inv in range(3):
        notes = []
        base = center - 6
        for j in range(3):
            pc = pcs[(inv + j) % 3]
            m = base + ((pc - base) % 12)
            while notes and m <= notes[-1]:
                m += 12
            notes.append(m)
        score = abs(np.mean(notes) - center)
        if best is None or score < best[0]:
            best = (score, notes)
    return best[1]


def bass_midi(ch):
    r, _ = triad(ch)
    m = 36 + ((r - 36) % 12)          # range C2..B2 (36..47)
    return m if m >= 37 else m + 12


# ------------------------------------------------------------------ lead melody (F# major)
A5s, F5s, C5s, F5, D5, A4s, D5s, G5s, B5, F4s = 82, 78, 73, 77, 74, 70, 75, 80, 83, 66
P1 = {"F#": [(0, 3, A5s), (3, 3, F5s), (6, 2, C5s)], "A#": [(0, 3, F5), (3, 3, D5), (6, 2, A4s)],
      "D#m": [(0, 3, F5s), (3, 3, D5s), (6, 2, A4s)], "B": [(0, 3, D5s), (3, 3, F5s), (6, 2, G5s)]}
P2 = {"F#": [(0, 3, A5s), (3, 3, F5s), (6, 2, C5s)], "A#": [(0, 3, F5), (3, 3, D5), (6, 2, F5)],
      "D#m": [(0, 4, F5s), (4, 4, A5s)], "B": [(0, 3, G5s), (3, 3, F5s), (6, 2, D5s)]}
P4 = {"F#": [(0, 3, A5s), (3, 3, F5s), (6, 2, C5s)], "A#": [(0, 3, F5), (3, 3, D5), (6, 2, A4s)],
      "D#m": [(0, 3, D5s), (3, 3, F5s), (6, 2, A5s)], "B": [(0, 4, B5), (4, 2, A5s), (6, 2, G5s)]}
PHRASES = [P1, P2, P1, P4]


def lead_notes(bar0, bar1):
    """(t, dur, midi) for the lead over bars [bar0, bar1)."""
    out = []
    for N in range(bar0, bar1):
        c = chords_new(N)
        if c is None:
            continue
        ph = PHRASES[((N - bar0) // 2) % 4]
        for h, ch in enumerate(c):
            t0 = T(N, 2 * h)
            if h == 1 and c[0] == c[1] and ch == "F#":
                out.append((t0, 8 * S16, F5s))      # held answer on a whole-bar tonic
                continue
            if ch in ph:
                for p, ln, m in ph[ch]:
                    out.append((t0 + p * S16, ln * S16, m))
            else:                                   # arpeggio fallback for other chords
                v = voicing(ch, center=76)
                for i, p in enumerate((0, 3, 6)):
                    out.append((t0 + p * S16, (3 if i < 2 else 2) * S16, v[i % 3]))
    return out


# ------------------------------------------------------------------ buses
class Bus:
    def __init__(self):
        self.x = np.zeros((2, N_TOTAL))

    def add(self, sig, t, gain=1.0, pan=0.0):
        sig = hs.to_st(np.asarray(sig, dtype=float))
        if pan:
            a = (pan + 1) * np.pi / 4
            sig = sig * np.array([[np.cos(a) * np.sqrt(2)], [np.sin(a) * np.sqrt(2)]])
        i = ns(t)
        if i < 0:
            sig = sig[:, -i:]
            i = 0
        j = min(N_TOTAL, i + sig.shape[1])
        if j > i:
            self.x[:, i:j] += sig[:, : j - i] * gain


buses = {k: Bus() for k in ("kick", "bass", "drums", "pad", "lead", "fx", "vox", "inst")}
kick_times = []

# ------------------------------------------------------------------ cached sounds
_cache = {}


def cached(key, fn):
    if key not in _cache:
        _cache[key] = fn()
    return _cache[key]


def kick_root_hz(ch):
    """Kick tail note for a chord: its root in the octave closest to 50 Hz."""
    r, _ = triad(ch)
    f = hz(24 + r)                                  # C1..B1
    return min((f, f * 2), key=lambda x: abs(np.log(x / 50.0)))


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def kick_for(ch, length=0.39):
    f = kick_root_hz(ch)
    return cached(("khs", round(f, 2), length), lambda: hs.kick_hardstyle(f, length))


KICK_HS = kick_for("F#", 0.39)
KICK_SHORT = kick_for("F#", 0.19)
KICK_ROLL = cached("kr", lambda: hs.kick_hardstyle(46.25, 0.095))
KICK_TEKK = KICK_HS
CLAP = hs.clap()
HAT_C = hs.hat(False)
HAT_O = hs.hat(True)
RIDE = hs.ride()
CRASH = hs.crash()
IMPACT = hs.impact()
SNARE = {}


def snare_v(pitch):
    k = int(pitch)
    if k not in SNARE:
        SNARE[k] = hs.snare(tone=k)
    return SNARE[k]


def kick(t, kind=KICK_TEKK, gain=1.0):
    """Kicks choke each other (like one drum-machine voice): the previous tail is cut with a 3 ms fade."""
    x = buses["kick"].x
    i = ns(t)
    f = ns(0.003)
    x[:, i:i + f] *= np.linspace(1, 0, f)
    x[:, i + f:i + ns(0.5)] = 0.0
    buses["kick"].add(kind, t, gain)
    kick_times.append(t)


def tekk_bass_note(t, ch, length, gain=1.0, cutoff=1800):
    m = bass_midi(ch)
    sig = cached(("tb", m, round(length, 3), cutoff), lambda: hs.tekk_bass(m, length, cutoff))
    buses["bass"].add(sig, t, gain)


def rev_bass_note(t, ch, length, gain=1.0):
    m = bass_midi(ch) - 12
    sig = cached(("rb", m, round(length, 3)), lambda: hs.reverse_bass(m, length))
    buses["bass"].add(sig, t, gain)


def pad_chord(t, ch, length, gain=1.0, cutoff=(900, 4200), center=66):
    v = voicing(ch, center)
    sig = cached(("pad", tuple(v), round(length, 3), cutoff), lambda: hs.pad(v, length, *cutoff))
    buses["pad"].add(sig, t, gain)


def pluck_chord(t, ch, gain=1.0):
    v = voicing(ch, 66)
    sig = cached(("pl", tuple(v)), lambda: hs.pluck(v + [v[0] + 12], 0.16))
    buses["pad"].add(sig, t, gain)


def lead(bar0, bar1, gain=1.0, cutoff=9000):
    for t, d, m in lead_notes(bar0, bar1):
        main = cached(("ld", m, round(d, 3), cutoff),
                      lambda: hs.supersaw([m], d * 0.96, voices=9, detune_cents=30, cutoff=cutoff, a=0.003,
                                          d=0.2, s=0.8, r=0.09, seed=m))
        low = cached(("ldl", m, round(d, 3)),
                     lambda: hs.supersaw([m - 12], d * 0.96, voices=7, detune_cents=22, cutoff=5000, a=0.003,
                                         d=0.2, s=0.75, r=0.09, seed=m + 100))
        buses["lead"].add(main, t, gain * 0.9)
        buses["lead"].add(low, t, gain * 0.55)


def roll(bar0, nbars, gain=0.55):
    """Accelerating snare roll ending at bar0+nbars."""
    tot = nbars * 16
    hits = []
    for b in range(nbars):
        frac = (b + 1) / nbars
        step = 4 if frac <= 0.26 else 2 if frac <= 0.51 else 1 if frac <= 0.76 else 0.5
        if nbars == 1:
            step = 1
        s = 0.0
        while s < 16 - 1e-9:
            hits.append((bar0 + b) * 16 + s)
            s += step
    for i, h in enumerate(hits):
        p = (h - bar0 * 16) / tot
        step = (hits[i + 1] - h) if i + 1 < len(hits) else 0.5
        dens = min(1.0, (step / 2) ** 0.5)          # fast rolls overlap: keep their sum level
        buses["drums"].add(snare_v(170 + 230 * p), h * S16, gain * dens * (0.25 + 0.75 * p ** 1.3))


def riser(bar0, nbars, gain=0.5):
    L = nbars * BAR
    buses["fx"].add(hs.noise_riser(L), T(bar0), gain)
    buses["fx"].add(hs.uplifter(L), T(bar0), gain * 0.7)


def impact(bar):
    buses["fx"].add(IMPACT, T(bar), 0.55)
    buses["drums"].add(CRASH, T(bar), 0.7)


def ring_tone(t, length, gain=0.35):
    """German ringback 'tuut', tuned to A#4 (major third of F#), phone-band limited."""
    n = ns(length)
    tt = hs.tv(n)
    x = np.sin(2 * np.pi * 466.16 * tt) * np.clip(tt / 0.01, 0, 1) * np.clip((length - tt) / 0.02, 0, 1)
    x = hs.butter(np.tanh(x * 1.5), "bandpass", [300, 3400], 2)
    buses["fx"].add(x, t, gain)


def phone_bell(t, length, gain=0.25, seed=0):
    """Old telephone bell: two inharmonic bells hammered at ~20 Hz."""
    n = ns(length)
    tt = hs.tv(n)
    f = 1180.0
    bell = sum(a * np.sin(2 * np.pi * f * r * tt + seed) for a, r in ((1, 1), (0.5, 2.76), (0.25, 5.40), (0.15, 8.93)))
    trill = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 20 * tt))
    env = np.clip(tt / 0.01, 0, 1) * np.clip((length - tt) / 0.05, 0, 1)
    x = hs.butter(bell * (0.3 + 0.7 * trill) * env, "bandpass", [400, 6000], 2)
    buses["fx"].add(hs.pan2(x, 0.25 if seed % 2 else -0.25), t, gain)


def busy_tone(t, n=3, gain=0.3):
    for i in range(n):
        ring_tone(t + i * BEAT, BEAT * 0.55, gain)


# ------------------------------------------------------------------ vocals
VOX, _ = sf.read(SRC / "vocals_st150.wav", always_2d=True)
VOX = VOX.T
OTHER, _ = sf.read(SRC / "other_st150.wav", always_2d=True)
OTHER = OTHER.T
OBASS, _ = sf.read(SRC / "bass_st150.wav", always_2d=True)
OBASS = OBASS.T


def stretched_seg(arr, t0_orig, t1_orig, fade=0.02):
    i0 = ns(t0_orig / R + LAG)
    i1 = ns(t1_orig / R + LAG)
    seg = arr[:, max(0, i0): i1].copy()
    f = ns(fade)
    if seg.shape[1] > 2 * f:
        seg[:, :f] *= np.linspace(0, 1, f)
        seg[:, -f:] *= np.linspace(1, 0, f)
    return seg


def place_orig(bus, arr, t0_orig, t1_orig, offset_bars, gain=1.0, fx=None):
    seg = stretched_seg(arr, t0_orig, t1_orig)
    if fx is not None:
        seg = fx(seg)
    buses[bus].add(seg, orig_to_new(t0_orig, offset_bars), gain)


def phone_fx(x):
    y = hs.butter(x, "bandpass", [380, 3200], 3)
    y = hs.peq(y, 1600, 5, 1.0)
    return np.tanh(y * 3.0) * 0.55


def vox_chop(t_orig0, t_orig1, t_new, gain=1.0, echo=False):
    seg = stretched_seg(VOX, t_orig0, t_orig1, fade=0.012)
    if echo:
        seg = hs.pingpong(seg, 3 * S16, fb=0.45, wet=0.45, taps=5)
    buses["vox"].add(seg, t_new, gain)


# ------------------------------------------------------------------ write the arrangement
def groove(N, name):
    """Drums + kick/bass for one bar according to section style (hardstyle)."""
    c = chords_new(N)
    if c is None:
        return
    for beat in range(4):
        t = T(N, beat)
        ch = c[0] if beat < 2 else c[1]
        last_bar = N == section_of(N)[2] - 1
        if name in ("drop", "drop_lead", "climax", "post", "outro"):
            kick(t, kick_for(ch))                      # pitched kick: the tail plays the root
            buses["drums"].add(HAT_O, t + 2 * S16, 0.32)
            buses["drums"].add(HAT_C, t + 3 * S16, 0.14)
            if beat in (1, 3):
                buses["drums"].add(CLAP, t, 0.62)
            if name in ("climax", "post", "drop_lead"):
                buses["drums"].add(RIDE, t + 2 * S16, 0.3)
            if last_bar and beat == 3 and name != "outro":
                kick(t + 2 * S16, KICK_ROLL, 0.8)
        elif name == "verse":                          # old-school: punch kick + reverse bass
            kick(t, KICK_SHORT)
            rev_bass_note(t + 2 * S16, ch, 2 * S16 - 0.004, 0.95)
            buses["drums"].add(HAT_C, t + 2 * S16, 0.24)
            if beat in (1, 3):
                buses["drums"].add(CLAP, t, 0.55)
        elif name == "verse_hs":                       # second verse: pitched kicks, short tail, plucks
            kick(t, kick_for(ch, 0.3))
            buses["drums"].add(HAT_C, t + 2 * S16, 0.24)
            buses["drums"].add(RIDE, t + 2 * S16, 0.2)
            if beat in (1, 3):
                buses["drums"].add(CLAP, t, 0.55)
            pluck_chord(t + 2 * S16, ch, 0.2)
        elif name == "intro":
            kick(t, KICK_HS, 0.6)
            buses["drums"].add(HAT_C, t + 2 * S16, 0.2)


def pads(N, name, gain, cutoff=(900, 4200)):
    c = chords_new(N)
    if c is None:
        return
    if c[0] == c[1]:
        pad_chord(T(N), c[0], BAR, gain, cutoff)
    else:
        pad_chord(T(N), c[0], 2 * BEAT, gain, cutoff)
        pad_chord(T(N, 2), c[1], 2 * BEAT, gain, cutoff)


print("arranging ...", flush=True)
for name, a, b in SECTIONS:
    for N in range(a, b):
        groove(N, name)
        if name in ("drop", "drop_lead", "climax", "post"):
            pads(N, name, 0.5 if name == "drop" else 0.42, (1200, 5200))
        elif name in ("build",):
            pads(N, name, 0.55, (500, 3000))
        elif name in ("bridge", "bridge_build"):
            pads(N, name, 0.75, (700, 5000))
        elif name == "julia":
            pads(N, name, 0.6, (900, 4500))
        elif name == "intro":
            pads(N, name, 0.35, (300, 1400))
        elif name == "outro":
            pads(N, name, 0.3, (1500, 500))

# leads
lead(33, 37, 0.9)
lead(68, 72, 0.9)
lead(84, 96, 0.85)
lead(96, 100, 1.0)
# screech calls: the last beat of every 4th bar in the drops (the classic hardstyle answer)
for name, a, b in SECTIONS:
    if name not in ("drop", "drop_lead", "climax"):
        continue
    for N in range(a + 3, b, 4):
        c = chords_new(N)
        r, _ = triad(c[1])
        m = 72 + ((r - 72) % 12)
        sig = cached(("scr", m), lambda: hs.screech(m, BEAT * 0.95))
        buses["lead"].add(sig, T(N, 3), 0.55)
# bridge: melody reveal on a soft, filtered pluck (no drums)
for N in range(72, 82):
    c = chords_new(N)
    for h, ch in enumerate(c):
        v = voicing(ch, 74)
        for i, s in enumerate((0, 2, 4, 6)):
            note = v[[0, 1, 2, 1][i]] + (12 if i == 2 else 0)
            sig = cached(("arp", note), lambda: hs.pluck([note], 0.2))
            buses["lead"].add(sig, T(N, 2 * h) + s * S16, 0.32 + 0.25 * (N >= 78))

# builds, impacts, fx
for bar0, nb in ((16, 4), (51, 4)):
    roll(bar0, nb + 1, 0.42)
    riser(bar0, nb + 1, 0.28)
for bar in (20, 55):                      # gap bars: kick roll into the drop
    for s in (8, 10, 12, 13, 14, 15):
        kick(T(bar) + s * S16, KICK_ROLL, 0.35 + 0.025 * s)
for bar in (8, 21, 43, 56, 84):
    impact(bar)
for bar in (29, 64, 92, 96):
    buses["drums"].add(CRASH, T(bar), 0.5)
roll(6, 2, 0.32)
riser(4, 4, 0.22)
roll(41, 2, 0.36)
riser(40, 3, 0.25)
roll(78, 4, 0.42)
riser(78, 6, 0.3)
roll(83, 1, 0.36)
buses["fx"].add(hs.downlifter(2.5), T(37), 0.45)
buses["fx"].add(hs.downlifter(2.5), T(72), 0.45)
buses["fx"].add(hs.downlifter(2.0), T(16), 0.35)
buses["fx"].add(hs.downlifter(2.0), T(51), 0.35)

# phone world: ringback tones + bells
for bar in (0, 2):
    ring_tone(T(bar), 3 * BEAT, 0.3)
phone_bell(T(4), 1.2, 0.18, 1)
for bar in (37, 39):
    ring_tone(T(bar), 3 * BEAT, 0.32)
phone_bell(T(82), 1.2, 0.2, 2)
for bar in (101, 103):
    ring_tone(T(bar), 3 * BEAT, 0.25)

# stop bar N100: one big hit, then the busy tone
kick(T(100), KICK_HS, 1.0)
impact(100)
pad_chord(T(100), "F#", 1.5, 0.5, (4000, 1200))
busy_tone(T(100, 1), 3, 0.3)
# ending: final hit on bar 105
kick(T(104, 3) + 2 * S16, KICK_ROLL, 0.8)
buses["fx"].add(IMPACT, T(105), 0.5)
buses["drums"].add(CRASH, T(105), 0.6)
pad_chord(T(105), "F#", 2.5, 0.55, (3500, 600))

# ------------------------------------------------------------------ vocals + original instrument
print("vocals ...", flush=True)
CUT = 158.85
PHONE0, PHONE1 = 67.40, 79.95
place_orig("vox", VOX, 0.0, PHONE0, 4)
place_orig("vox", VOX, PHONE0, PHONE1, 4, 1.0, phone_fx)
place_orig("vox", VOX, PHONE1, CUT, 4)
place_orig("vox", VOX, CUT, 184.6, 6)
# original instruments in the intro and in the phone call (keeps their harmony under the vocal)
place_orig("inst", OTHER, 0.0, ORIG_DB + 4 * ORIG_BAR + 0.05, 4, 0.9)
place_orig("inst", OBASS, 0.0, ORIG_DB + 4 * ORIG_BAR + 0.05, 4, 0.6)
place_orig("inst", OTHER, PHONE0 - 0.6, PHONE1, 4, 0.8, phone_fx)
# chops
JULIA = (5.96, 8.38)                       # "Julia, bitte ruf mich an!"
RUF = (51.00, 52.12)                       # "Ruf mich mal an"
RUF_NOKIA = (51.00, 53.34)                 # "Ruf mich mal an auf meinem Nokia"
beat_julia = ORIG_DB + 2.5 * ORIG_BAR      # beat the word "Julia" sits on in the original
vox_chop(*JULIA, T(82) - (beat_julia - JULIA[0]) / R, 1.0, echo=True)
beat_ruf = ORIG_DB + 24.5 * ORIG_BAR
for bar, beat, which in ((96, 2, RUF_NOKIA), (98, 0, JULIA), (99, 2, RUF)):
    ref = beat_julia if which is JULIA else beat_ruf
    t_on = T(bar, beat)
    vox_chop(*which, t_on - (ref - which[0]) / R, 0.95)
vox_chop(*JULIA, T(102, 0) - (beat_julia - JULIA[0]) / R, 0.7, echo=True)

# ------------------------------------------------------------------ mix
print("mixing ...", flush=True)
n = N_TOTAL
# intro: groove under a lowpass that opens over the 4 bars
i4 = ns(T(4))
for k in ("kick", "bass", "drums"):
    buses[k].x[:, :i4] = hs.sweep(buses[k].x[:, :i4], 220, 2600, "lowpass", q=0.9)
sc_hits = [ns(t) for t in kick_times]
sc_pad = hs.sidechain_env(n, sc_hits, depth=0.85, release=0.28)
sc_lead = hs.sidechain_env(n, sc_hits, depth=0.55, release=0.22)
sc_vox = hs.sidechain_env(n, sc_hits, depth=0.08, release=0.10)
sc_bass = hs.sidechain_env(n, sc_hits, depth=0.9, attack=0.001, release=0.09)

# vocal first: its envelope ducks the mid-range instruments so the words sit on top of the beat
vox = buses["vox"].x
vox = hs.butter(vox, "highpass", 140, 2)
vox = hs.peq(vox, 320, -3.0, 1.0)
vox = hs.peq(vox, 3200, 4.0, 0.9)
vox = hs.shelf(vox, 9000, 2.5, high=True)
vox = hs.comp(vox, thresh_db=-24, ratio=4.0, attack=0.003, release=0.08, makeup_db=5)
vox_wet = hs.reverb(vox, wet=0.14, length=1.6, decay=0.4, hp=500)[:, :n]
from scipy import signal as _sig
_lvl = np.abs(vox).max(axis=0)
_a, _r = np.exp(-1 / (0.02 * SR)), np.exp(-1 / (0.25 * SR))
_env = np.maximum(_sig.lfilter([1 - _r], [1, -_r], _lvl), _sig.lfilter([1 - _a], [1, -_a], _lvl))
_ref = np.percentile(_env[_env > 1e-4], 90) if (_env > 1e-4).any() else 1.0
_k = np.clip(_env / _ref, 0, 1)
duck_mid = 1 - 0.40 * _k        # pads + lead
duck_drm = 1 - 0.15 * _k        # claps / hats
duck_low = 1 - 0.10 * _k        # bass
vox = vox_wet * sc_vox

kickb = buses["kick"].x
kickb = hs.butter(kickb, "highpass", 28, 2)
kickb = hs.peq(kickb, 3000, -3.0, 0.9)          # room for the vocal's presence
kickb = kickb * (1 - 0.15 * _k)                 # the long tails step back a little under the words

bass = buses["bass"].x * sc_bass * duck_low
bass = hs.butter(bass, "highpass", 32, 2)

drums = buses["drums"].x
drums = hs.reverb(drums, wet=0.12, length=1.2, decay=0.25)[:, :n] * duck_drm

pad = buses["pad"].x * sc_pad
pad = hs.butter(pad, "highpass", 180, 2)
pad = hs.reverb(pad, wet=0.25, length=2.5, decay=0.7)[:, :n] * sc_pad
pad = hs.peq(pad, 2500, -2.5, 0.8) * duck_mid

lead_b = buses["lead"].x
lead_b = hs.pingpong(lead_b, 3 * S16, fb=0.35, wet=0.18, taps=4)[:, :n]
lead_b = hs.reverb(lead_b, wet=0.28, length=2.6, decay=0.8)[:, :n] * sc_lead
lead_b = hs.peq(lead_b, 2800, -2.0, 0.9) * duck_mid

inst = buses["inst"].x
inst = hs.butter(inst, "highpass", 60, 2) * sc_pad

fx = buses["fx"].x
fx = hs.reverb(fx, wet=0.2, length=2.5, decay=0.7)[:, :n]

GAIN = {"kick": 0.68, "bass": 0.50, "drums": 0.52, "pad": 1.45, "lead": 0.80, "vox": 1.55, "inst": 0.85,
        "fx": 0.5}
stems = {"kick": kickb, "bass": bass, "drums": drums, "pad": pad, "lead": lead_b, "vox": vox, "inst": inst, "fx": fx}
SHAVE = {"kick": 2.0, "bass": 3.0, "drums": 4.0, "pad": 2.0, "lead": 4.0, "vox": 2.0, "inst": 1.0, "fx": 2.0}
stems = {k: hs.clip_rel(v, SHAVE[k]) * GAIN[k] * 10 ** (SHAVE[k] / 20) for k, v in stems.items()}
mix = sum(stems.values())

# master: tilt + glue + soft clip + limiter, aimed at hard dance loudness
mix = hs.butter(mix, "highpass", 25, 2)
mix = hs.shelf(mix, 9500, 1.0, high=True)
pk = np.abs(mix).max()
print(f"pre-master peak {20*np.log10(pk):.1f} dBFS")
mix = mix * (10 ** (-3 / 20) / pk)          # premaster peak -3 dBFS
mix = hs.comp(mix, thresh_db=-16, ratio=1.8, attack=0.012, release=0.16)


def master_to(x, target_lufs):
    g_db = 0.0
    for _ in range(6):
        y = hs.limiter(hs.clipper(x * 10 ** (g_db / 20), -0.3), ceiling_db=-1.4)
        L = hs.lufs(y)
        g_db += (target_lufs - L)
    pre = x * 10 ** (g_db / 20)
    clipped = hs.clipper(pre, -0.3)
    y = hs.limiter(clipped, ceiling_db=-1.4)
    print(f"  clip shaved {20*np.log10(np.abs(pre).max()/np.abs(clipped).max()):.1f} dB, "
          f"limiter GR max {20*np.log10(np.abs(clipped).max()/max(np.abs(y).max(),1e-9)):.1f} dB")
    return y, g_db


master, g = master_to(mix, -9.5)
print(f"master: gain {g:+.1f} dB, {hs.lufs(master):.2f} LUFS, peak {20*np.log10(np.abs(master).max()):.2f} dBFS")

out = SRC
(out / "remix_stems").mkdir(exist_ok=True)
for k, v in stems.items():
    sf.write(out / "remix_stems" / f"{k}.wav", v.T.astype(np.float32), SR)
sf.write(out / "remix_premaster.wav", mix.T.astype(np.float32), SR)
# trim trailing silence (keep 3 s tail after bar 108)
end = ns(NBARS * BAR + 3.0)
fade = ns(1.0)
master = master[:, :end]
master[:, -fade:] *= np.linspace(1, 0, fade) ** 2
sf.write(out / "remix_master.wav", master.T.astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "bar": BAR, "sections": SECTIONS, "tiktok": {"bar0": 82, "bar1": 100.6,
           "t0": T(82) - 0.18, "t1": T(100) + 1.0}}, open(out / "remix_layout.json", "w"), indent=1)
json.dump([chords_new(N) for N in range(NBARS)], open(out / "chords_new.json", "w"))
print("done", master.shape[1] / SR, "s")
