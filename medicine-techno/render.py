"""Medicine (Jason Remix) – emotional melodic techno rework. Offline renderer.

    python3 render.py --out out/medicine_techno.wav [--stems out/stems]

The original was tracked to a click at 62.5 BPM, so at 125 BPM every original bar is exactly two
techno bars and the vocal/guitar stems drop onto the grid without time-stretching. Bar numbers below are
techno bars; bar 0 of every 8-bar cycle is the Cm chord (cycle: Cm Cm Ab Ab Eb Eb Bb Bb).
"""
import argparse
import json
import numpy as np
import soundfile as sf

import engine as E
import instruments as I
from engine import SR, db, add_at, stereo, svf, sos_filter, pan

P = json.load(open("analysis/plan.json"))

BPM = P["bpm"]
BEAT = 60.0 / BPM
BAR = 4 * BEAT
S16 = BEAT / 4
TOTAL_BARS = 200
TAIL = 10.0
N = int((TOTAL_BARS * BAR + TAIL) * SR)


def b2s(bar):
    return int(round(bar * BAR * SR))


def auto(points, n=N):
    """piecewise-linear automation from [(bar, value), ...] -> per-sample array"""
    xs = np.array([b2s(p[0]) for p in points], dtype=float)
    ys = np.array([p[1] for p in points], dtype=float)
    return np.interp(np.arange(n), xs, ys)


def auto_exp(points, n=N):
    """automation interpolated in the log domain (for cutoff frequencies)"""
    return np.exp(auto([(b, np.log(v)) for b, v in points], n))


def in_ranges(x, ranges):
    return any(a <= x < b for a, b in ranges)


# ------------------------------------------------------------------ harmony (vi – IV – I – V in Eb, as in the original)
CHORDS = {
    "Cm": dict(root=36, pad=[55, 60, 62, 63, 67], arp=[60, 63, 67, 70, 72, 74, 75, 79], piano=[48, 55, 60, 62, 63, 67]),
    "Ab": dict(root=32, pad=[56, 60, 63, 67], arp=[60, 63, 67, 68, 72, 75, 79, 80], piano=[44, 51, 56, 60, 63, 67]),
    "Eb": dict(root=39, pad=[55, 58, 63, 65, 70], arp=[58, 63, 65, 67, 70, 75, 77, 79], piano=[39, 46, 55, 58, 63, 70]),
    "Bb": dict(root=34, pad=[53, 58, 62, 65, 69], arp=[58, 62, 65, 69, 70, 74, 77, 81], piano=[46, 53, 58, 62, 65, 69]),
}
CYCLE = ["Cm", "Cm", "Ab", "Ab", "Eb", "Eb", "Bb", "Bb"]


def chord_at(bar):
    return CYCLE[int(bar) % 8]


# ------------------------------------------------------------------ arrangement (techno bars)
#   0– 16 intro (beatless): pads, original guitar, felt piano, "pick it up … start again"
#  16– 32 kick fades in, rumble, hats, arp low; "second chance … irrelevant"
#  32– 64 groove + verse vocals ("you could still be …", "warm heart …", "from all the medicine")
#  64– 72 groove peak with "medicine" calls
#  72–104 breakdown: piano, guitar, choir, the big vocal lines, snare roll + riser, drop lands in "disintegrating"
# 104–136 drop 1: lead plays the vocal hook, "from all the medicine"
# 136–152 break 2 + stutter build
# 152–176 drop 2 (lead an octave up), 176–200 outro: "… from all the medicine"
KICK = [(16, 72), (104, 136), (148, 192)]
CLAP = [(40, 72), (112, 136), (152, 184)]
HATS = [(24, 72), (104, 136), (152, 188)]
OPEN_HATS = [(48, 72), (112, 136), (160, 184)]
SHAKER = [(32, 72), (104, 136), (152, 184)]
RIDE = [(64, 72), (120, 136), (160, 176)]
PERC = [(40, 72), (104, 136), (152, 184)]
ROLL_BASS = [(32, 72), (104, 136), (152, 184)]
DRIVE_BASS = [(64, 72), (104, 136), (152, 184)]   # rolling 16ths instead of offbeats
RUMBLE = [(24, 72), (104, 136), (152, 192)]
ARP = [(24, 72), (88, 192)]
LEAD = [(104, 136), (152, 176)]
PIANO = [(8, 32), (72, 104), (136, 152), (184, 200)]
SNARE_ROLLS = [(96, 104), (144, 152)]
RISERS = [(12, 16), (62, 64), (96, 104), (144, 152)]
IMPACTS = [(32, 0.45), (72, 0.8), (104, 1.0), (152, 1.0)]
CRASHES = [(32, 0.6), (64, 0.8), (104, 1.0), (120, 0.7), (152, 1.0), (168, 0.7)]
SILENT_GAPS = [(103.5, 104.0), (151.5, 152.0)]   # the breath before each drop: only the voice


def gap(pos):
    return any(a <= pos < b for a, b in SILENT_GAPS)


# ------------------------------------------------------------------ rhythm section
def track_kick():
    out = np.zeros(N)
    hits = []
    k = I.kick(tune_hz=P.get("kick_hz", 49.0), length=0.40)
    for bar in range(TOTAL_BARS):
        if not in_ranges(bar, KICK):
            continue
        for beat in range(4):
            pos = bar + beat / 4
            if gap(pos):
                continue
            s = b2s(pos)
            add_at(out, k, s)
            hits.append(s)
    hp = auto([(0, 20), (16, 1000), (24, 20), (147.99, 20), (148, 800), (152, 20), (TOTAL_BARS, 20)])
    out = svf(out, hp, 0.1, "hp")
    gain = auto([(0, 1), (184, 1), (192, 0.7), (200, 0.7)])
    return stereo(out * gain), np.array(hits)


def track_rumble(kick_mono, hits):
    ir = E.make_ir(3.0, 2.2, damp_start=600, damp_end=200, width=0.3, seed=3, early=False)
    wet = E.convolve(kick_mono, ir)
    wet = sos_filter(wet, "lowpass", 170, 4)
    wet = E.soft_clip(wet * 3.0, 2.5)
    wet = sos_filter(wet, "lowpass", 220, 2)
    wet = sos_filter(wet, "highpass", 32, 2)
    gate = np.zeros(N)
    for a, b in RUMBLE:
        gate[b2s(a):b2s(b)] = 1
    gate = np.convolve(gate, np.ones(4410) / 4410, mode="same")
    sc = E.sidechain_env(N, hits, depth=1.0, release=BEAT * 0.75, attack=0.002, shape=1.6)
    return wet * (gate * sc)[:, None] * 0.5


def track_bass(hits):
    out = np.zeros(N)
    for bar in range(TOTAL_BARS):
        if not in_ranges(bar, ROLL_BASS):
            continue
        root = CHORDS[chord_at(bar)]["root"]
        drive = in_ranges(bar, DRIVE_BASS)
        for beat in range(4):
            for st in ((1, 2, 3) if drive else (2,)):
                pos = bar + beat / 4 + st / 16
                if gap(pos):
                    continue
                L = S16 * (0.92 if drive else 1.7)
                n = I.bass_note(root, L, cutoff=330 if drive else 260, env_amt=1500 if drive else 900, decay=0.05)
                add_at(out, n * (1.0 if st == 2 else 0.78), b2s(pos))
    sc = E.sidechain_env(N, hits, depth=0.85, release=BEAT * 0.55, shape=1.8)
    return stereo(sos_filter(out * sc, "highpass", 30, 2))


def track_drums():
    out = np.zeros((N, 2))
    clap = I.clap()
    hat_c = [I.hat() for _ in range(8)]
    ohat = I.open_hat()
    shak = [I.shaker() for _ in range(6)]
    rid = I.ride()
    rng = np.random.default_rng(5)
    perc_pat = [0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0]
    perc_a = I.perc(430, decay=0.045)
    perc_b = I.perc(575, decay=0.035)
    for bar in range(TOTAL_BARS):
        for st in range(16):
            pos = bar + st / 16
            if gap(pos):
                continue
            s = b2s(pos)
            hum = int(rng.normal(0, 0.0015) * SR)
            if in_ranges(bar, CLAP) and st in (4, 12):
                add_at(out, pan(clap, 0.0) * 0.9, s)
            if in_ranges(bar, HATS) and st % 4 == 2:
                if in_ranges(bar, OPEN_HATS):
                    add_at(out, pan(ohat, 0.15) * 0.75, s + hum)
                else:
                    add_at(out, pan(hat_c[rng.integers(8)], 0.15) * 0.9, s + hum)
            if in_ranges(bar, SHAKER):
                acc = 0.5 if st % 4 == 2 else (0.32 if st % 2 == 1 else 0.2)
                add_at(out, pan(shak[rng.integers(6)], -0.35) * acc, s + hum)
            if in_ranges(bar, RIDE) and st % 4 == 0:
                add_at(out, pan(rid, 0.3) * 0.9, s)
            if in_ranges(bar, PERC) and perc_pat[st]:
                p = perc_a if (st // 4) % 2 == 0 else perc_b
                add_at(out, pan(p, -0.5 if st < 8 else 0.45) * 0.55, s + hum)
    room = E.make_ir(1.2, 0.7, damp_start=7000, damp_end=3000, seed=11)
    out = out + E.convolve(out, room) * 0.12
    out = sos_filter(out, "lowpass", 13500, 2)
    # hats/percs fade in over the intro
    gain = auto([(0, 0), (24, 0.0), (24.01, 0.55), (32, 1.0), (184, 1.0), (188, 0.6), (200, 0)])
    return out * gain[:, None]


def track_snare_rolls():
    out = np.zeros((N, 2))
    for a, b in SNARE_ROLLS:
        length = b - a
        pos = float(a)
        while pos < b - 0.5:
            rel = (pos - a) / length
            div = 4 if rel < 0.25 else 8 if rel < 0.5 else 16 if rel < 0.85 else 32
            hit = I.snare(0.25, 180 + 240 * rel) * (0.1 + 0.65 * rel ** 1.7)
            add_at(out, pan(hit, 0.0), b2s(pos))
            pos += 1.0 / div
    hp = np.full(N, 30.0)
    for a, b in SNARE_ROLLS:
        hp[b2s(a):b2s(b)] = np.linspace(250, 1500, b2s(b) - b2s(a))
    out = svf(out, hp, 0.2, "hp")
    verb = E.make_ir(2.5, 1.8, seed=21)
    return out + E.convolve(out, verb) * 0.35


def track_fx():
    out = np.zeros((N, 2))
    for a, b in RISERS:
        end = b - 0.5 if any(g0 <= b - 0.5 < g1 for g0, g1 in SILENT_GAPS) else b
        r = I.riser((end - a) * BAR - 0.02, f0=200, f1=10000)
        add_at(out, r * (0.9 if b - a >= 8 else 0.55), b2s(a))
        if b - a >= 4:
            end = b - 0.5 if any(g0 <= b - 0.5 < g1 for g0, g1 in SILENT_GAPS) else b
            add_at(out, I.reverse_crash(BAR) * 0.7, b2s(end - 1))
    for d, g in IMPACTS:
        add_at(out, I.impact() * g, b2s(d))
    for d, g in CRASHES:
        add_at(out, I.crash() * g, b2s(d))
    return out


# ------------------------------------------------------------------ music
def track_pads():
    out = np.zeros((N, 2))
    for bar in range(0, TOTAL_BARS, 2):
        ch = CHORDS[chord_at(bar)]
        x = I.pad_chord(ch["pad"], 2 * BAR + 0.15, attack=0.9, release=2.2, cutoff=7000, detune=0.24)
        add_at(out, x, b2s(bar) - int(0.04 * SR))
    cut = auto_exp([(0, 300), (16, 1700), (32, 1000), (64, 2000), (72, 800), (88, 2400), (103.5, 4200), (104, 3000),
                    (136, 1300), (151.5, 4500), (152, 4000), (176, 2400), (192, 900), (200, 450)])
    out = svf(out, cut, 0.12, "lp")
    gain = auto([(0, 0.0), (6, 0.8), (16, 0.9), (32, 0.55), (64, 0.7), (72, 1.0), (104, 0.6), (136, 1.0),
                 (152, 0.6), (176, 0.75), (192, 1.0), (200, 0.0)])
    return out * gain[:, None]


def arp_note(ch, bar, step):
    notes = CHORDS[ch]["arp"]
    order = [0, 2, 4, 1, 3, 5, 2, 6, 0, 3, 5, 2, 4, 7, 3, 5]
    return notes[order[(step + (bar % 2) * 3) % 16]]


def track_arp():
    out = np.zeros((N, 2))
    for bar in range(TOTAL_BARS):
        if not in_ranges(bar, ARP):
            continue
        ch = chord_at(bar)
        up = 0
        for st in range(16):
            pos = bar + st / 16
            if gap(pos):
                continue
            m = arp_note(ch, bar, st) + up
            vel = 1.0 if st % 4 == 0 else 0.72 if st % 2 == 0 else 0.6
            n = I.pluck(m, S16 * 1.8, cutoff=900, env_amt=4200, decay=0.07, res=0.5)
            add_at(out, pan(n * vel, 0.25 * np.sin(st * 0.9)), b2s(pos))
    cut = auto_exp([(0, 300), (24, 300), (32, 650), (56, 1500), (64, 2200), (72, 3200), (72.5, 350), (88, 350),
                    (96, 1000), (103.5, 5500), (104, 6000), (136, 2600), (144, 900), (151.5, 7000), (176, 5000),
                    (192, 300), (200, 200)])
    out = svf(out, cut, 0.35, "lp")
    gain = auto([(0, 0), (24, 0.0), (28, 0.7), (64, 0.9), (72, 0.9), (72.5, 0.0), (88, 0.0), (90, 0.75), (104, 0.85),
                 (136, 0.8), (176, 0.8), (192, 0.0), (200, 0)])
    return out * gain[:, None]


def track_piano():
    out = np.zeros((N, 2))
    pat = [(0, 0, 1.0), (1, 1, 0.55), (2, 2, 0.7), (3, 3, 0.6), (4, 4, 0.8), (6, 3, 0.55), (8, 5, 0.75), (10, 2, 0.5),
           (12, 4, 0.65), (14, 3, 0.5)]
    for bar in range(0, TOTAL_BARS, 2):
        if not in_ranges(bar, PIANO):
            continue
        notes = CHORDS[chord_at(bar)]["piano"]
        for eighth, idx, vel in pat:
            pos = bar + eighth / 8
            if gap(pos):
                continue
            m = notes[idx]
            x = I.felt_piano(m, BEAT * 1.6, vel=vel)
            jitter = int(np.random.default_rng(bar * 31 + eighth).normal(0, 0.006) * SR)
            add_at(out, pan(x, (m - 58) / 30), b2s(pos) + jitter)
    gain = auto([(0, 0), (8, 0), (10, 0.7), (16, 0.6), (32, 0.3), (72, 0.9), (104, 0.0), (136, 0.0), (137, 0.85), (152, 0.0),
                 (184, 0.0), (186, 0.85), (200, 0.6)])
    return out * gain[:, None]


def track_lead():
    """drop lead: a Bb–G–Eb figure lifted from "you could still be what you want to" and "medicine" """
    out = np.zeros((N, 2))
    mel = P["lead"]  # [beat_in_8bar_cycle, dur_beats, midi]
    for a, b in LEAD:
        for cyc in range(a, b, 8):
            up = 12 if cyc == 168 else 0
            prev = None
            for beat, dur, m in mel:
                pos = cyc + beat / 4
                if pos >= b or gap(pos):
                    continue
                note = I.lead_note(m + up, dur * BEAT * 0.95,
                                   glide_from=prev if prev is not None and abs(prev - (m + up)) <= 5 else None,
                                   vib=0.004, attack=0.015, release=0.35, cutoff=4200 if not up else 5600)
                add_at(out, note, b2s(pos))
                prev = m + up
    gain = auto([(0, 0), (104, 0.0), (106, 0.75), (136, 0.75), (136.01, 0), (152, 0), (152.01, 0.85), (176, 0.85),
                 (176.01, 0), (200, 0)])
    return out * gain[:, None]


# ------------------------------------------------------------------ the original recording (stems)
T_CM = P["orig_t_cm"]
OBAR = P["orig_bar"]


def load(path):
    y, sr = sf.read(path, always_2d=True)
    assert sr == SR, sr
    return y


def orig_s(ob):
    return T_CM + ob * OBAR


def cut_clip(src, ob0, ob1, fade_in=0.02, fade_out=0.06):
    a, b = int(orig_s(ob0) * SR), int(orig_s(ob1) * SR)
    seg = src[max(a, 0):b].copy()
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    w = np.ones(len(seg))
    w[:fi] = np.linspace(0, 1, fi) ** 2
    w[-fo:] = np.linspace(1, 0, fo) ** 2
    return seg * w[:, None]


def track_vocals(hits):
    voc = load(P["stems"]["vocals"])
    out = np.zeros((N, 2))
    for ob0, ob1, shift, g, _ in P["vocal_clips"]:
        add_at(out, cut_clip(voc, ob0, ob1) * g, b2s(ob0 + shift))
    # "medicine" calls and stutters: the sung onset lands where it sat against beat 3 in the original
    w0, w1, onset = P["medicine_word"]
    word = cut_clip(voc, w0, w1, 0.01, 0.12)
    me = cut_clip(voc, w0, onset + 0.11, 0.005, 0.03)
    calls = np.zeros((N, 2))
    for b in P["medicine_calls"]:
        add_at(calls, word, b2s(b + (onset - 0.5 - int(onset)) + (w0 - onset)))
    for b in P["me_stutters"]:
        add_at(calls, me * 0.85, b2s(b + (w0 - onset)))
    out = out + calls * 0.95

    out = sos_filter(out, "highpass", 140, 2)
    out = E.eq(out, "peak", 300, -2.5, 1.0)
    out = E.eq(out, "peak", 3200, 1.5, 0.8)
    out = E.eq(out, "highshelf", 8000, 2.5)
    out = E.compress(out, thresh_db=-24, ratio=3.0, attack=0.006, release=0.12, makeup_db=4)
    sc = E.sidechain_env(N, hits, depth=0.15, release=BEAT * 0.5)
    dry = out * sc[:, None]
    plate = E.make_ir(3.2, 2.6, predelay=0.03, damp_start=9000, damp_end=2500, seed=31)
    hall = E.make_ir(9.0, 7.5, predelay=0.07, damp_start=7000, damp_end=1200, seed=41)
    dly = E.delay(out, BEAT * 0.75, feedback=0.42, taps=9, lp=3800, hp=400)
    throws = E.delay(calls, BEAT * 0.5, feedback=0.55, taps=10, lp=3000, hp=500)
    big = auto([(0, 1.0), (16, 0.8), (32, 0.35), (64, 0.55), (72, 1.0), (104, 0.4), (136, 1.0), (152, 0.4),
                (176, 0.7), (192, 1.2), (200, 1.2)])
    wet_plate = E.convolve(out, plate) * 0.25
    wet_hall = E.convolve(out + dly * 0.5, hall) * 0.45 * big[:, None]
    wet = (wet_plate + wet_hall + dly * 0.2 + throws * 0.35) * sc[:, None]
    return dry, wet


def track_choir():
    """granular choir frozen from one sustained sung vowel, pitched onto the chord tones"""
    voc = load(P["stems"]["vocals"]).mean(axis=1)
    s0, s1, src_midi = P["choir_source"]
    src = voc[int(s0 * SR):int(s1 * SR)]
    src = src / (np.abs(src).max() + 1e-9)
    rng = np.random.default_rng(77)
    out = np.zeros((N, 2))
    grain = int(0.12 * SR)
    hop = int(0.024 * SR)
    win = np.hanning(grain)
    for bar in range(0, TOTAL_BARS, 2):
        if not in_ranges(bar, P["choir_ranges"]):
            continue
        tones = CHORDS[chord_at(bar)]["pad"][-3:]
        L = int((2 * BAR + 1.5) * SR)
        seg = np.zeros((L, 2))
        for m in tones:
            ratio = 2 ** ((m - src_midi) / 12)
            need = int(grain * ratio) + 2
            for s in range(0, L - grain, hop):
                off = rng.integers(0, max(1, len(src) - need))
                g = src[off:off + need]
                gi = np.interp(np.arange(grain) * ratio, np.arange(len(g)), g)
                p = rng.uniform(-0.85, 0.85)
                seg[s:s + grain] += np.outer(gi * win, [np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)])
        env = E.adsr(L, 1.2, 1.0, 1.0, 1.4, gate_len=2 * BAR)
        add_at(out, seg * env[:, None] / len(tones) * 0.11, b2s(bar))
    out = sos_filter(out, "highpass", 250, 2)
    out = sos_filter(out, "lowpass", 6500, 2)
    gain = auto([(0, 0.0), (8, 0.6), (16, 0.6), (72, 0.6), (88, 1.0), (104, 1.0), (136, 0.8), (152, 0.8), (184, 0.6), (200, 1.0)])
    return out * gain[:, None]


def track_guitar():
    """the original guitar figure (instrumental stem), high-passed and washed out"""
    g = load(P["stems"]["inst"])
    out = np.zeros((N, 2))
    for ob0, ob1, shift, gain in P["guitar_clips"]:
        add_at(out, cut_clip(g, ob0, ob1, 0.5, 1.5) * gain, b2s(ob0 + shift))
    out = sos_filter(out, "highpass", 230, 2)
    cut = auto_exp([(0, 700), (16, 3500), (72, 1200), (88, 4000), (104, 1200), (136, 1500), (152, 2500), (184, 1500), (200, 2500)])
    return svf(out, cut, 0.1, "lp")


# ------------------------------------------------------------------ mix
def mix(stems_out=None):
    kick, hits = track_kick()
    t = {}
    t["kick"] = kick * db(-6.5)
    t["rumble"] = track_rumble(kick.mean(axis=1), hits) * db(-13.0)
    t["bass"] = track_bass(hits) * db(-7.5)
    t["drums"] = track_drums() * db(-3.0)
    t["snare"] = track_snare_rolls() * db(-6.0)
    t["fx"] = track_fx() * db(-7.0)

    music = {
        "pads": track_pads() * db(-6.0),
        "arp": track_arp() * db(-7.0),
        "piano": track_piano() * db(-3.0),
        "lead": track_lead() * db(-8.0),
        "choir": track_choir() * db(-5.0),
        "guitar": track_guitar() * db(-5.0),
    }
    vdry, vwet = track_vocals(hits)
    vlift = db(auto([(0, 0), (64, 0), (64.01, 1.5), (72, 1.5), (72.01, 2.5), (103.9, 2.5), (104, 3), (136, 3), (136.01, 2.5),
                     (151.9, 2.5), (152, 3.5), (176, 3.5), (176.01, 0.5), (200, 0.5)]))
    vdry, vwet = vdry * vlift[:, None], vwet * vlift[:, None]
    # duck lead + arp under the voice so the words stay on top
    venv = E._env_follow(np.abs(vdry).max(axis=1), np.exp(-1 / (0.03 * SR)), np.exp(-1 / (0.35 * SR)))
    venv = np.clip(venv / (np.percentile(venv[venv > 1e-4], 90) + 1e-9), 0, 1)
    music["lead"] = E.eq(music["lead"], "peak", 2600, -3.0, 0.9) * db(-6.0 * venv)[:, None]
    music["arp"] = music["arp"] * db(-4.0 * venv)[:, None]
    sc_music = E.sidechain_env(N, hits, depth=0.55, release=BEAT * 0.6, shape=2.0)
    hall = E.make_ir(6.0, 4.8, predelay=0.04, damp_start=8000, damp_end=1400, seed=51)
    sends = {"pads": 0.35, "arp": 0.45, "piano": 0.55, "lead": 0.4, "choir": 0.6, "guitar": 0.6}
    music_sum = sum(music.values())
    send_sum = sum(music[k] * v for k, v in sends.items())
    arp_dly = E.delay(music["arp"] + music["lead"] * 0.6, BEAT * 0.75, feedback=0.45, taps=8, lp=5000, hp=500)
    hall_ret = E.convolve(send_sum + arp_dly * 0.4, hall)
    vduck = db(-3.0 * venv * auto([(0, 1), (200, 1)]))  # whole music bus gives way to the voice
    t["music"] = (music_sum + arp_dly * 0.35 + hall_ret * 0.55) * (sc_music * vduck)[:, None] * db(4.0)

    t["vocal"] = vdry * db(-1.0)
    t["vocal_fx"] = vwet * db(-3.0)

    ramp = int(0.008 * SR)
    for a, b in SILENT_GAPS:  # the breath: everything but the voice drops out
        s0, s1 = b2s(a), b2s(b)
        g = np.ones(N)
        g[s0:s1] = 0
        g[s0:s0 + ramp] = np.linspace(1, 0, ramp)
        g[s1 - ramp:s1] = np.linspace(0, 1, ramp)
        for k in ("kick", "rumble", "bass", "drums", "music", "snare", "fx"):
            t[k] = t[k] * g[:, None]

    # macro dynamics: the arc of the whole track (applied before the master limiter)
    arc = db(auto([(0, -7), (16, -4), (16.01, -3.5), (32, -1.5), (32.01, -1), (64, -1), (64.01, 0), (72, 0), (72.01, -5),
                   (88, -4.5), (96, -3), (103.5, -0.5), (104, 0.5), (136, 0.5), (136.01, -4.5), (144, -4), (151.5, -0.5),
                   (152, 1.0), (176, 1.0), (176.01, -1), (192, -2.5), (192.01, -4), (200, -6), (210, -6)]))
    for k in t:
        t[k] = t[k] * arc[:, None]

    if stems_out:
        import os
        os.makedirs(stems_out, exist_ok=True)
        for k, v in t.items():
            sf.write(f"{stems_out}/{k}.wav", v.astype(np.float32), SR, subtype="FLOAT")
    return sum(t.values()), t


def master(x, target_lufs=-9.5):
    import pyloudnorm as pyln
    x = sos_filter(x, "highpass", 25, 2)
    x = E.eq(x, "peak", 350, -1.2, 0.8)
    x = E.eq(x, "highshelf", 12000, -1.0)
    x = E.compress(x, thresh_db=-14, ratio=2.0, attack=0.03, release=0.25, knee_db=8)
    meter = pyln.Meter(SR)
    for _ in range(3):
        L = meter.integrated_loudness(x)
        x = x * db((target_lufs + 1.5) - L)
        x = np.tanh(x * 1.15) / 1.15
        x = E.limiter(x, ceiling_db=-1.0)
    print(f"master: {meter.integrated_loudness(x):.2f} LUFS integrated, peak {20 * np.log10(np.abs(x).max()):.2f} dBFS")
    # gentle fade at the very end
    fade = int(6 * SR)
    x[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    return x


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="out/medicine_techno.wav")
    ap.add_argument("--stems", default=None)
    a = ap.parse_args()
    m, _ = mix(stems_out=a.stems)
    print("premaster peak", float(np.abs(m).max()))
    y = master(m)
    sf.write(a.out, y.astype(np.float32), SR, subtype="FLOAT")
    print("wrote", a.out, f"{len(y) / SR:.1f}s")
