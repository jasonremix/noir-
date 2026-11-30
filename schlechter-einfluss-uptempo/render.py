"""LEZA - Schlechter Einfluss (Uptempo Festival Remix) - full render.

Usage: python3 render.py [BPM]   (needs work/st{BPM}_*.wav from stretch.py)
"""
import sys
import numpy as np
import soundfile as sf
import pedalboard as pb
import librosa
from fxlib import *

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = f"{int(BPM)}"
BEAT = 60.0 / BPM
BAR = 4 * BEAT
t0, per = load_grid()
D0 = t0 + per            # first downbeat of the original (s)
R = per / BEAT           # stretch factor original -> remix


def T(bar, beat=0.0):
    """Remix timeline position (s)."""
    return bar * BAR + beat * BEAT


def S(obar):
    """Position of original bar `obar` inside the stretched stems (s)."""
    return (D0 + obar * 4 * per) / R


END_BAR = 112
N = int((T(END_BAR) + 7.0) * SR)

stems = {n: to_stereo(sf.read(f"work/st{TAG}_{n}.wav")[0]) for n in ["vocals", "other", "bass"]}

# --------------------------------------------------------------------------- arrangement
# (name, new_from, new_to, orig bar aligned to new_from)
SECTIONS = [
    ("intro", 0, 8, 52),
    ("kickintro", 8, 16, 20),
    ("hook1", 16, 32, 4),
    ("rap", 32, 40, 44),
    ("break", 40, 48, 52),
    ("build", 48, 56, 60),
    ("drop1a", 56, 64, 76),
    ("drop1b", 64, 72, 76),
    ("hook2", 72, 88, 28),
    ("drop2a", 88, 96, 76),
    ("drop2b", 96, 104, 76),
    ("outro", 104, 112, 84),
]


def section_of(bar):
    for s in SECTIONS:
        if s[1] <= bar < s[2]:
            return s
    return SECTIONS[-1]


def orig_bar(bar):
    s = section_of(int(np.floor(bar)))
    return s[3] + (bar - s[1])


# --------------------------------------------------------------------------- harmony
# bass root per half bar of the original (chroma of the bass stem); cycle as fallback
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
CYCLE = ["G#", "C", "F", "C#"]


def analyse_roots():
    b, _ = sf.read("work/stem_bass.wav")
    b = b.mean(1)
    bb = librosa.resample(b, orig_sr=SR, target_sr=11025)
    C = librosa.feature.chroma_cqt(y=bb, sr=11025, hop_length=256, fmin=librosa.note_to_hz("C1"),
                                   n_octaves=4, bins_per_octave=36)
    fr = 11025 / 256
    roots = {}
    for n in range(0, 93):
        for h in range(2):
            a = D0 + n * 4 * per + h * 2 * per
            e = a + 2 * per
            seg = C[:, int(a * fr):int(e * fr)]
            energy = np.sqrt(np.mean(b[int(a * SR):int(e * SR)] ** 2))
            roots[(n, h)] = NAMES[int(np.argmax(seg.mean(1)))] if (seg.shape[1] and energy > 0.03) else CYCLE[n % 4]
    return roots


ROOTS = analyse_roots()


def root_at(bar, beat):
    ob = orig_bar(bar + beat / 4.0)
    return ROOTS.get((int(np.floor(ob)), int((ob % 1) >= 0.5)), CYCLE[int(np.floor(ob)) % 4])


def kick_midi(name):
    pc = NAMES.index(name)
    return 29 + ((pc - 5) % 12)          # F1 .. E2 window


# --------------------------------------------------------------------------- kick samples
def load(fn):
    x = to_stereo(sf.read(fn)[0])
    i = int(np.argmax(np.abs(x).max(1) > 0.02))
    return x[max(0, i - 20):]


loop = to_stereo(sf.read("in/uptempo_loop.wav")[0])
P217 = 60 / 217.0
ku_raw = loop[int((0.022 + 4 * P217) * SR):int((0.022 + 5 * P217) * SR)]
# the loop cuts every kick after 276 ms. Extend it with a crossfaded sustain loop of its own tail
# (150..268 ms) so up-tuned kicks never leave gaps, while the first 270 ms - which carry the
# perceived pitch - stay untouched.
_a, _b, _xf = int(0.150 * SR), int(0.268 * SR), int(0.012 * SR)
_seg = ku_raw[_a:_b]
_ext = ku_raw[:_b].copy()
for _ in range(2):
    _w = np.linspace(0, 1, _xf)[:, None]
    _ext[-_xf:] = _ext[-_xf:] * (1 - _w) + _seg[:_xf] * _w
    _ext = np.vstack([_ext, _seg[_xf:]])
ku_raw = fade(_ext, 0, 0.03)
kh_raw = load("in/horns_kick.wav")
fb_raw = load("in/feedback_kick.wav")

KLEN = BEAT - 0.004


def kick_pitch(y):
    """Perceived body pitch (MIDI) inside the window a kick actually plays (harmonic salience)."""
    seg = y[int(0.06 * SR):int((BEAT - 0.02) * SR)].mean(1)
    Nf = 1 << 17
    Sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n=Nf))
    fq = np.fft.rfftfreq(Nf, 1 / SR)
    cands = np.arange(30, 110, 0.1)
    sc = [sum(np.interp(c * h, fq, Sp) / h ** 0.5 for h in range(1, 7)) for c in cands]
    return 69 + 12 * np.log2(cands[int(np.argmax(sc))] / 440)


def build_variants(raw, native_midi):
    out = {}
    ref = None
    for name in NAMES:
        target = kick_midi(name)
        nominal = target - native_midi
        y = resample_pitch(raw, nominal)
        if abs(target - kick_pitch(y)) > 0.15:  # wobbly bodies: search the shift whose playback window hits the root
            grid = np.arange(nominal - 1.3, nominal + 1.31, 0.1)
            err = np.array([abs(target - kick_pitch(resample_pitch(raw, s))) for s in grid])
            robust = np.maximum(err, np.maximum(np.roll(err, 1), np.roll(err, -1)))[1:-1]
            y = resample_pitch(raw, grid[1:-1][int(np.argmin(robust))])   # centre of a stable plateau
        y = fade(y, 0.0004, 0.0)
        r = np.sqrt(np.mean(y[:int(0.2 * SR)] ** 2))
        out[name] = (y, r)
    ref = np.median([v[1] for v in out.values()])
    return {k: v[0] * (ref / v[1]) for k, v in out.items()}


KU = build_variants(ku_raw, 31.6)        # uptempo kick, body ~50.8 Hz (harmonic-salience)
KH = build_variants(kh_raw, 32)          # horns hardstyle kick, native ~Ab1
for d in (KU, KH):
    pk = max(np.abs(v).max() for v in d.values())
    for k in d:
        d[k] = d[k] / pk
for k in KU:                              # the drops (horns kick) must hit harder than the vocal parts
    KU[k] = KU[k] * db(-2.0)
SCREECH = resample_pitch(fb_raw, 1.95)   # feedback whistle F#6 -> Ab6 (3rd of Fm / root of Ab)
SCREECH = fade(SCREECH[:int(2 * BEAT * SR)], 0.0004, 0.08)
SCREECH /= np.abs(SCREECH).max()
FINAL_KICK = fade(KH["F"][:int(1.6 * SR)], 0, 0.5)   # untruncated, with the horns tail

# --------------------------------------------------------------------------- buses
KICK = zeros(N)
KICK_TEASE = zeros(N)
MUS = zeros(N)
BASS = zeros(N)
VOX = zeros(N)
CHOP = zeros(N)
PERC = zeros(N)
FX = zeros(N)
REV_SEND = zeros(N)
DLY_SEND = zeros(N)
kick_hits = []           # (time, depth) for sidechain


def kick_pattern(bar):
    if bar % 16 == 15:
        return [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
    if bar % 8 == 7:
        return [0, 1, 2, 3, 3.5]
    return [0, 1, 2, 3]


KICK_PLAN = {}
for b in range(4, 8):
    KICK_PLAN[b] = ("KU", kick_pattern(b), "tease")
for b in range(8, 40):
    KICK_PLAN[b] = ("KU", kick_pattern(b), None)
KICK_PLAN[52] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[53] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[54] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[55] = ("KU", [i * 0.25 for i in range(8)], "build")
for b in range(56, 72):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
KICK_PLAN[71] = ("KH", [0, 1, 2, 2.5, 3], None)
for b in range(72, 86):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
KICK_PLAN[86] = ("KH", [i * 0.5 for i in range(8)], "roll")
KICK_PLAN[87] = ("KH", [i * 0.25 for i in range(8)], "roll")
for b in range(88, 104):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
for b in range(104, 110):
    KICK_PLAN[b] = ("KU", kick_pattern(b) if b != 109 else [0, 1, 2, 3, 3.5], None)

SCREECH_BARS = {62, 70, 94, 102}

for bar, (kind, beats, tag) in sorted(KICK_PLAN.items()):
    bank = KU if kind == "KU" else KH
    if bar in SCREECH_BARS:
        beats = [b for b in beats if b < 2]
        add(FX, SCREECH, T(bar, 2), db(-3))
        kick_hits.append((T(bar, 2), 1.0))
    hits = [T(bar, b) for b in beats]
    nxt = hits[1:] + [T(bar + 1)]
    for b, t, tn in zip(beats, hits, nxt):
        smp = bank[root_at(bar, b)]
        L = min(KLEN, tn - t - 0.003)
        k = fade(smp[:int(L * SR)], 0, 0.005 if L > 0.1 else 0.003)
        g = 1.0 if (b % 1 == 0) else 0.85
        if tag == "tease":
            add(KICK_TEASE, k, t, g)
        else:
            add(KICK, k, t, g)
        kick_hits.append((t, 1.0 if tag != "tease" else 0.4))

add(KICK, FINAL_KICK, T(112), 1.0)
kick_hits.append((T(112), 1.0))

# --------------------------------------------------------------------------- music + vocals
def place(dst, stem, o_from, o_to, new_at, gain=1.0, fin=0.01, fout=0.02):
    seg = stems[stem][int(S(o_from) * SR):int(S(o_to) * SR)]
    add(dst, fade(seg, fin, fout), new_at, gain)


for name, nf, nt, of in SECTIONS:
    place(MUS, "other", of, of + (nt - nf), T(nf), 1.0, 0.004, 0.006)

# bass stem only where no kicks run
place(BASS, "bass", 52, 60, T(0), 0.8, 0.01, 0.01)
place(BASS, "bass", 52, 60, T(40), 1.0, 0.01, 0.01)
place(BASS, "bass", 60, 64, T(48), 0.9, 0.01, 0.2)

VOCAL_SEGS = [
    # orig_from, orig_to, aligned orig bar, new bar of alignment, gain
    (3.55, 19.95, 4, 16, 1.0),      # hook 1 (pickup "Deine")
    (43.9, 51.98, 44, 32, 1.0),     # rap
    (52.0, 59.7, 52, 40, 1.0),      # break
    (59.8, 67.0, 60, 48, 1.0),      # build line(s)
    (27.6, 43.0, 28, 72, 1.0),      # hook 2
    (83.4, 91.4, 84, 104, 1.0),     # outro
]
for of, ot, oa, na, g in VOCAL_SEGS:
    place(VOX, "vocals", of, ot, T(na) - (S(oa) - S(of)), g, 0.02, 0.06)
    add(REV_SEND, stems["vocals"][int(S(of) * SR):int(S(ot) * SR)], T(na) - (S(oa) - S(of)), 0.12)

# --------------------------------------------------------------------------- vocal chops
def chop(o_from, o_to):
    return fade(stems["vocals"][int(S(o_from) * SR):int(S(o_to) * SR)], 0.006, 0.03)


CH_SE = chop(5.62, 6.40)            # "schlechter Einfluss"
CH_SE_LEAD = S(6.0) - S(5.62)        # seconds before the downbeat
CH_SCH = chop(5.62, 5.80)            # "schlech-"
CH_LINE = chop(3.72, 6.85)           # full first line
CH_LINE_LEAD = S(4.0) - S(3.72)


def chop_at(bar, kind="dry", gain=1.0, dly=0.3, rev=0.25):
    t = T(bar) - CH_SE_LEAD
    x = CH_SE
    if kind == "radio":
        x = svf(svf(x, 500, "hp"), 3800, "lp") * 1.4
    if kind == "crush":
        x = pbproc(x, pb.Pedalboard([pb.Bitcrush(bit_depth=7), pb.Distortion(drive_db=8)])) * 0.6
    add(CHOP, x, t, gain)
    add(DLY_SEND, x, t, dly * gain)
    add(REV_SEND, x, t, rev * gain)


def stutter(bar, beat_from, beat_to, step_beats, semis_from=0, semis_to=4, gain=0.9):
    beats = np.arange(beat_from, beat_to, step_beats)
    for i, b in enumerate(beats):
        st = semis_from + (semis_to - semis_from) * i / max(1, len(beats) - 1)
        piece = resample_pitch(CH_SCH, st)[:int(step_beats * BEAT * SR * 0.9)]
        add(CHOP, fade(piece, 0.002, 0.012), T(bar, b), gain)


# intro: whole first line far away, then the kick intro shouts the hook
line = svf(svf(CH_LINE, 300, "hp"), 4500, "lp")
add(CHOP, line, T(4) - CH_LINE_LEAD, 0.55)
add(REV_SEND, line, T(4) - CH_LINE_LEAD, 0.9)
add(DLY_SEND, line, T(4) - CH_LINE_LEAD, 0.5)
chop_at(8, "dry", 1.0, 0.45, 0.3)
chop_at(12, "radio", 0.9, 0.5, 0.3)
# build -> drop 1
stutter(54, 2, 4, 0.5, 0, 2, 0.75)
stutter(55, 0, 2, 0.25, 2, 7, 0.85)
add(FX, reverse_reverb(CH_SE, tail=1.5), T(56) - CH_SE_LEAD - 1.5 - len(CH_SE) / SR, 0.5)
chop_at(56, "dry", 1.1, 0.35, 0.3)
chop_at(60, "radio", 0.9, 0.45, 0.2)
chop_at(64, "dry", 1.0, 0.35, 0.25)
stutter(67, 2, 3.5, 0.25, 0, 5, 0.6)
chop_at(68, "dry", 1.0, 0.45, 0.25)
# hook 2 -> drop 2
stutter(87, 0, 2, 0.25, 2, 7, 0.85)
add(FX, reverse_reverb(CH_SE, tail=1.5), T(88) - CH_SE_LEAD - 1.5 - len(CH_SE) / SR, 0.5)
chop_at(88, "dry", 1.1, 0.35, 0.3)
chop_at(92, "crush", 1.0, 0.5, 0.2)
chop_at(96, "dry", 1.0, 0.35, 0.25)
stutter(99, 2, 3.5, 0.25, 0, 5, 0.6)
chop_at(100, "crush", 1.0, 0.5, 0.2)
# ending
chop_at(112, "dry", 1.0, 0.6, 0.6)

# --------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()
for bar, (kind, beats, tag) in KICK_PLAN.items():
    if tag is not None:
        continue
    for b in range(4):
        add(PERC, OH, T(bar, b + 0.5), db(-17 if kind == "KU" else -15))
    if 96 <= bar < 104:
        for s in range(16):
            if s % 4:
                add(PERC, CHH, T(bar, s * 0.25), db(-25 if s % 2 else -22))

for bar, g in [(8, -11), (16, -10), (32, -12), (40, -8), (56, -7), (64, -11), (72, -9), (80, -11),
               (88, -7), (96, -10), (104, -10), (112, -6)]:
    add(PERC, CR, T(bar), db(g))
for bar in [8, 16, 40, 56, 72, 88, 104]:
    rc = reverse_fx(crash(BAR * (1 if bar not in (56, 88) else 0.75), 0.6))
    add(FX, rc, T(bar) - len(rc) / SR - (0 if bar not in (56, 88) else 0.0), db(-13))
for bar, g in [(40, -4), (56, -3), (72, -9), (88, -3), (112, -2)]:
    add(FX, impact(), T(bar), db(g))
add(FX, downlifter(2 * BAR), T(40), db(-4))
add(FX, downlifter(BAR), T(104), db(-10))
add(FX, downlifter(3 * BAR, g0=-6), T(112), db(-2))

# risers
add(FX, noise_riser(T(8) - T(4), g0=-36, g1=-12), T(4))
add(FX, noise_riser(T(32) - T(30), g0=-36, g1=-18), T(30))
add(FX, fade(noise_riser(T(56) - T(48), g0=-34, g1=-6), 0, 0.02), T(48))
add(FX, fade(saw_riser(T(56) - T(52), 53, 77, g0=-34, g1=-12), 0, 0.02), T(52))
add(FX, fade(noise_riser(T(88) - T(84), g0=-30, g1=-6), 0, 0.02), T(84))
add(FX, fade(saw_riser(T(88) - T(86), 60, 77, g0=-30, g1=-12), 0, 0.02), T(86))
add(FX, noise_riser(T(104) - T(100), g0=-36, g1=-16), T(100))


def snare_roll(bar0, bar1_beat_end, plan):
    """plan: list of (bar, step_beats) ; rises in level, pitch and brightness."""
    events = []
    for bar, step in plan:
        b = 0.0
        while b < 4 - 1e-9:
            t = T(bar, b)
            if t < bar1_beat_end - 1e-6:
                events.append(t)
            b += step
    n = len(events)
    for i, t in enumerate(events):
        p = i / max(1, n - 1)
        s = snare(body_hz=180 * 2 ** (p * 9 / 12))
        s = svf(s, 150 + 900 * p, "hp", poles=2)
        add(PERC, s, t, db(-26 + 18 * p))


snare_roll(48, T(55, 2), [(48, 1), (49, 1), (50, 0.5), (51, 0.5), (52, 0.25), (53, 0.25), (54, 0.125), (55, 0.125)])
snare_roll(86, T(87, 2), [(86, 0.25), (87, 0.125)])

# --------------------------------------------------------------------------- automation
def sec(bar):
    return T(bar)


# music: high-pass (make room for the kick) / low-pass sweeps / gain
mus_hp = Auto(N, 30.0)
mus_lp = Auto(N, 20000.0)
mus_gain = Auto(N, 1.0)
mus_hp.set(sec(8), sec(40), 170)
mus_hp.set(sec(48), sec(50), 30)
mus_hp.set(sec(50), sec(55) + 2 * BEAT, 40, 1400, "ease")
mus_hp.set(sec(55) + 2 * BEAT, sec(56), 1400)
mus_hp.set(sec(56), sec(86), 190)
mus_hp.set(sec(86), sec(87) + 2 * BEAT, 190, 1500, "ease")
mus_hp.set(sec(87) + 2 * BEAT, sec(88), 1500)
mus_hp.set(sec(88), sec(110), 190)
mus_hp.set(sec(110), sec(113), 190, 600)
mus_lp.set(0, sec(8), 350, 9000, "ease")
mus_lp.set(sec(8), sec(16), 1800, 16000, "ease")
mus_lp.set(sec(110), sec(112), 16000, 900, "exp")
mus_gain.set(0, sec(8), 0.85)
mus_gain.set(sec(8), sec(16), 0.8)
mus_gain.set(sec(16), sec(40), 0.85)
mus_gain.set(sec(40), sec(48), 1.0)
mus_gain.set(sec(48), sec(55) + 2 * BEAT, 0.95)
mus_gain.set(sec(55) + 2 * BEAT, sec(56), 0.0)
mus_gain.set(sec(56), sec(72), 0.95)
mus_gain.set(sec(72), sec(87) + 2 * BEAT, 0.85)
mus_gain.set(sec(87) + 2 * BEAT, sec(88), 0.0)
mus_gain.set(sec(88), sec(104), 1.0)
mus_gain.set(sec(104), sec(113), 0.85)

MUS = svf(MUS, mus_hp.v, "hp", poles=2)
MUS = svf(MUS, mus_lp.v, "lp", q=0.9, poles=4)
# drops: a touch of drive + phaser on the hook synth for festival bite
drop_mask = Auto(N, 0.0)
for a, b in [(56, 72), (88, 104)]:
    drop_mask.set(sec(a), sec(b), 1.0)
driven = pbproc(MUS, pb.Pedalboard([pb.Distortion(drive_db=9), pb.Gain(-7)]))
phased = pbproc(MUS, pb.Pedalboard([pb.Phaser(rate_hz=0.35, depth=0.6, centre_frequency_hz=1300, feedback=0.3, mix=0.5)]))
ph_mask = Auto(N, 0.0)
ph_mask.set(sec(96), sec(104), 1.0)
MUS = MUS * (1 - 0.45 * drop_mask.v[:, None]) + driven * 0.45 * drop_mask.v[:, None]
MUS = MUS * (1 - ph_mask.v[:, None]) + phased * ph_mask.v[:, None]
# break gets width + space
br = Auto(N, 0.0)
br.set(sec(40), sec(48), 1.0)
br.set(sec(0), sec(8), 0.7)
wide = pbproc(MUS, pb.Pedalboard([pb.Chorus(rate_hz=0.4, depth=0.25, centre_delay_ms=9, feedback=0.0, mix=0.4)]))
MUS = MUS * (1 - br.v[:, None]) + wide * br.v[:, None]
add(REV_SEND, MUS * (0.08 + 0.35 * br.v[:, None]), 0)
MUS *= mus_gain.v[:, None]

# tape stop into hook 2 (kicks + music + perc), final tape stop on the music
for bus in ("MUS", "KICK", "PERC"):
    globals()[bus] = tape_stop(globals()[bus], T(71, 2), T(72), 1.6)
MUS = tape_stop(MUS, T(111, 1), T(112), 1.8)
BASS = tape_stop(BASS, T(111, 1), T(112), 1.8)

# kick tease (intro): low-passed, opening up
tease_lp = Auto(N, 160.0)
tease_lp.set(sec(4), sec(8), 160, 1400, "ease")
KICK_TEASE = svf(KICK_TEASE, tease_lp.v, "lp", poles=4) * 0.42
# build kicks: low-pass opening into the drop
k_lp = Auto(N, 20000.0)
k_lp.set(sec(52), sec(55) + 2 * BEAT, 250, 12000, "ease")
KICK = svf(KICK, k_lp.v, "lp", poles=2)


# rap section: the original only had an 808 there -> add a power-chord supersaw pad on the bass roots
def supersaw_chord(midis, length, voices=5, detune=0.14):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = zeros(n)
    for m in midis:
        f = 440 * 2 ** ((m - 69) / 12)
        for v in range(voices):
            d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
            ph = (t * f * 2 ** (d / 12) + RNG.uniform()) % 1.0
            sgl = 2 * ph - 1
            pan = v / (voices - 1)
            out[:, 0] += sgl * (1 - 0.6 * pan)
            out[:, 1] += sgl * (0.4 + 0.6 * pan)
    return out / (len(midis) * voices)


PAD = zeros(N)
for bar in range(32, 40):
    for h in range(2):
        rt = root_at(bar, 2 * h)
        m = 48 + ((NAMES.index(rt) - 0) % 12)          # C3..B3
        if m > 54:
            m -= 12
        seg = supersaw_chord([m, m + 7, m + 12, m + 19], 2 * BEAT)
        add(PAD, fade(seg, 0.01, 0.02), T(bar, 2 * h))
pad_env = Auto(N, 0.0)
pad_env.set(T(32), T(39, 3), 1.0)
pad_env.set(T(39, 3), T(40), 1.0, 0.001)
PAD = svf(svf(PAD, 220, "hp", poles=2), 2600, "lp", q=0.8) * pad_env.v[:, None]
PAD = pbproc(PAD, pb.Pedalboard([pb.Chorus(rate_hz=0.3, depth=0.3, centre_delay_ms=8, mix=0.5)]))
PAD = PAD / (np.abs(PAD).max() + 1e-9) * db(-14)
add(REV_SEND, PAD, 0, 0.3)
print("rap roots:", [(b, root_at(b, 0), root_at(b, 2)) for b in range(32, 40)])
# sidechain
sc_music = sidechain(N, [(t, d) for t, d in kick_hits if t >= T(4)], depth=0.62, tau=0.085)
sc_vox = sidechain(N, kick_hits, depth=0.18, tau=0.06)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
MUS *= sc_music[:, None]
BASS *= sc_music[:, None]
PAD *= sc_music[:, None]
VOX_DRY = VOX.copy()
CHOP *= sc_vox[:, None]

# vocals: clean-up + presence + glue
vchain = pb.Pedalboard([
    pb.HighpassFilter(110),
    pb.Compressor(threshold_db=-20, ratio=3.0, attack_ms=4, release_ms=90),
    pb.PeakFilter(cutoff_frequency_hz=3200, gain_db=2.5, q=0.8),
    pb.HighShelfFilter(cutoff_frequency_hz=9000, gain_db=2.0),
    pb.Distortion(drive_db=2),
    pb.Gain(1.5),
])
VOX = pbproc(VOX, vchain) * sc_vox[:, None]
vox_gain = Auto(N, 1.0)
vox_gain.set(sec(40), sec(48), 0.95)
vox_gain.set(sec(71) + 2 * BEAT, sec(88), db(1.5))
VOX *= vox_gain.v[:, None]

# delay throws: auto-send on the line endings ("... Einfluss bin")
for tb in [30.4, 54.3, 86.3, 110.3]:
    a, b = int(T(tb) * SR), int(T(tb + 0.55) * SR)
    w = np.linspace(0, 1, b - a)[:, None] ** 0.5
    DLY_SEND[a:b] += VOX_DRY[a:b] * 0.7 * w
    REV_SEND[a:b] += VOX_DRY[a:b] * 0.4 * w

# sends
def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(7000),
                          pb.Delay(delay_seconds=t, feedback=0.42, mix=1.0)])
DLY = zeros(N)
DLY[:, 0] = pbproc(DLY_SEND, _dly(0.75 * BEAT))[:, 0]   # dotted 1/8 left
DLY[:, 1] = pbproc(DLY_SEND, _dly(0.50 * BEAT))[:, 1]   # 1/8 right
rv = pb.Pedalboard([pb.HighpassFilter(280), pb.Reverb(room_size=0.88, damping=0.45, wet_level=1.0, dry_level=0.0, width=1.0),
                    pb.LowpassFilter(9000)])
REV = pbproc(REV_SEND + 0.25 * DLY, rv)
REV *= sc_fx[:, None] * 0.5 + 0.5
DLY *= sc_fx[:, None]

# kick bus: tight low end + a little extra grit, peaks tamed
KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=3), pb.Gain(-3)]))
KICK += pbproc(KICK_TEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
FX *= sc_fx[:, None] * 0.4 + 0.6
PERC = svf(PERC, 300, "hp", poles=2)

# --------------------------------------------------------------------------- mix
mix = (KICK * db(-2.5)
       + MUS * db(-1.0)
       + PAD * db(0.0)
       + BASS * db(-2.0)
       + VOX * db(2.0)
       + CHOP * db(1.0)
       + DLY * db(-7)
       + REV * db(-5)
       + PERC * db(0)
       + FX * db(-1))

np.save(f"work/mix_{TAG}.npy", mix.astype(np.float32))
stems_out = dict(kick=KICK * db(-2.5), music=MUS * db(-1) + BASS * db(-2) + PAD, vocals=VOX * db(2.0) + CHOP * db(1.0),
                 fx=PERC + FX * db(-1) + DLY * db(-7) + REV * db(-5))
for k, v in stems_out.items():
    sf.write(f"work/bus_{TAG}_{k}.wav", v.astype(np.float32), SR, subtype="FLOAT")
print("rendered premaster", mix.shape, "peak", np.abs(mix).max())
