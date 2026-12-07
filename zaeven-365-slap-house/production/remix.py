"""365 (ZAEVEN Slap House Remix): arrangement, sound placement, mix and master.

    python production/remix.py            -> full mix + instrumental + preview, stems in build/
Run from zaeven-365-slap-house/.
"""
import json
import sys
import time
import numpy as np
import soundfile as sf

import dsp as D
import instruments as I
import vocals as V
from dsp import SR, db, filt, eq, stereo

T0 = time.time()
BPM = 126.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
S16 = BEAT / 4
CYC = 2 * BAR
N_BARS = 84
TAIL = 4.5
TOTAL = int((N_BARS * BAR + TAIL) * SR)
VARIANT = sys.argv[1] if len(sys.argv) > 1 else 'full'      # full | preview
PREVIEW_CUT = 28 * BAR                                       # preview ends on the bar-28 downbeat


# mix gains (dB), tuned with production/qc.py against the target balance
G = {'kick': -9.0, 'clap': -12.0, 'hats': -7.0, 'perc': -12.0, 'roll': -9.0, 'bass': -1.5, 'sub': -7.0,
     'pad': -6.0, 'piano': -8.0, 'pluck': -3.0, 'lead': 2.0, 'fx': -7.0, 'vox': 3.0, 'chops': -1.0}


def bt(bar, step=0.0):
    return bar * BAR + step * S16


def log(*a):
    print(f'[{time.time() - T0:6.1f}s]', *a, flush=True)


# ============================================================================ structure
SECTIONS = [
    ('Atmospheric Intro', 0, 4), ('Vocal Intro', 4, 12), ('Build Passage', 12, 16),
    ('Build-up 1', 16, 20), ('Drop 1', 20, 28), ('Bass Instrumental', 28, 36),
    ('Emotional Break', 36, 48), ('Build-up 2', 48, 56), ('Main Drop', 56, 64),
    ('Main Drop II', 64, 72), ('Final Instrumental', 72, 80), ('Outro', 80, 84),
]


def section(bar):
    for name, a, b in SECTIONS:
        if a <= bar < b:
            return name
    return 'Tail'


def sec_start(bar):
    for name, a, b in SECTIONS:
        if a <= bar < b:
            return a
    return bar


# chords: name -> (bass pitch class, pad voicing midi)
CH = {
    'Gm':     (7,  [55, 58, 62, 67]),
    'Gsus4':  (7,  [55, 60, 62, 67]),
    'F':      (5,  [53, 57, 60, 65]),
    'Ebmaj7': (3,  [51, 55, 58, 62]),
    'C7':     (0,  [48, 55, 58, 64]),
    'Bb/D':   (2,  [50, 53, 58, 62]),
    'C9sus':  (0,  [48, 55, 58, 62]),
    'F/C':    (0,  [48, 53, 57, 60]),
    'Csus2':  (0,  [48, 55, 60, 62]),
    'Eb/Bb':  (10, [51, 55, 58, 63]),
    'Gm/Bb':  (10, [50, 55, 58, 62]),
    'Eb/G':   (7,  [51, 55, 58, 63]),
}
LOOP = ['Gm', 'Gsus4', 'F', 'Ebmaj7']
TURN = ['C7', 'C7', 'Bb/D', 'C9sus']           # original cycles 13 / 27
HOOKEND = ['C9sus', 'C9sus', 'F/C', 'Ebmaj7']  # original cycles 17 / 31
BR18 = ['Ebmaj7', 'Csus2', 'F', 'Eb/Bb']
BR19 = ['Gm/Bb', 'Csus2', 'F', 'Eb/G']
CYCLES = {9: TURN, 13: HOOKEND, 18: BR18, 19: BR19, 27: TURN, 31: HOOKEND}


def chord_at_slot(slot):
    r = slot // 4
    return CYCLES.get(r, LOOP)[slot % 4]


N_SLOTS = N_BARS * 2


def slot_t(slot):
    return slot * 2 * BEAT


def bass_mid(pc):     # slap layer: Eb2..D3
    return 39 + ((pc - 3) % 12)


# ============================================================================ tracks
TR = {}
EVENTS = {'kick': [], 'clap': [], 'hat': [], 'openhat': [], 'snare': [], 'perc': [], 'crash': [],
          'impact': [], 'riser': [], 'bass': [], 'lead': [], 'vocal_blocks': [], 'chops': []}


def track(name):
    if name not in TR:
        TR[name] = np.zeros((TOTAL, 2))
    return TR[name]


def allowed(t, keep=False):
    return VARIANT == 'full' or keep or t < PREVIEW_CUT - 1e-6


def place(name, sig, t, gain=1.0, pan=0.0, keep=False):
    if not allowed(t, keep):
        return
    buf = track(name)
    if sig.ndim == 1:
        sig = stereo(sig, pan)
    a = int(round(t * SR))
    if a < 0:
        sig = sig[-a:]; a = 0
    b = min(TOTAL, a + sig.shape[0])
    buf[a:b] += sig[: b - a] * gain


# ============================================================================ drums
KICK = I.kick()
CLAP = I.clap()
HAT_C = [I.hat(0.032, s) for s in range(4)]
HAT_O = I.hat(0.16, 9, 0.9)
SHAKER = [I.shaker(s) for s in range(4)]
RIM = I.rim()
SNR = I.snare_roll_hit()
CRASH = I.crash(3.2)
REVC = I.reverse_crash(2 * BEAT * 2)
IMPACT = I.impact(3.6)
PERC = {f: I.perc_blip(f) for f in (587.3, 740.0, 880.0, 1174.7)}

KICK_TIMES = []


def kick_at(t, gain=1.0, keep=False):
    if allowed(t, keep):
        KICK_TIMES.append(t)
        EVENTS['kick'].append(round(t, 4))
    place('kick', KICK, t, gain, keep=keep)


def drums():
    for bar in range(N_BARS):
        sec = section(bar)
        four = sec in ('Build Passage', 'Build-up 1', 'Drop 1', 'Bass Instrumental', 'Main Drop',
                       'Main Drop II', 'Final Instrumental') or (sec == 'Build-up 2')
        for beat in range(4):
            t = bt(bar, beat * 4)
            # ---- kick
            if four:
                last_beat_gap = (bar in (19, 55) and beat == 3) or (bar == 27 and beat == 3 and False)
                if bar == 79 and beat >= 2:
                    last_beat_gap = True
                if not last_beat_gap:
                    g = 1.0
                    if sec == 'Build-up 2' and bar < 52:
                        g = 0.8
                    kick_at(t, g)
            if sec == 'Emotional Break' and bar >= 44 and beat == 0:
                kick_at(t, 0.45)          # heartbeat under the last 4 bars of the break
            # ---- clap on 2 & 4
            if beat in (1, 3):
                clap_on = sec in ('Drop 1', 'Bass Instrumental', 'Main Drop', 'Main Drop II', 'Final Instrumental') \
                    or (sec == 'Build Passage' and bar >= 14)
                if bar == 79 and beat == 3:
                    clap_on = False
                if clap_on:
                    g = 0.85 if sec == 'Build Passage' else 1.0
                    place('clap', CLAP, t, g)
                    EVENTS['clap'].append(round(t, 4))
            # ---- hats
            hats_on = sec in ('Build Passage', 'Drop 1', 'Bass Instrumental', 'Main Drop', 'Main Drop II',
                              'Final Instrumental') or (sec == 'Build-up 1' and bar < 19) or \
                (sec == 'Build-up 2' and bar >= 52 and bar < 55)
            if hats_on:
                th = bt(bar, beat * 4 + 2)
                opener = sec in ('Bass Instrumental', 'Main Drop', 'Main Drop II') or (sec == 'Final Instrumental' and bar < 78)
                if opener:
                    place('hat', HAT_O, th, 0.55, pan=0.15)
                    EVENTS['openhat'].append(round(th, 4))
                else:
                    place('hat', HAT_C[(bar + beat) % 4], th, 0.75, pan=0.12)
                    EVENTS['hat'].append(round(th, 4))
                # 16th shaker in drops
                if sec in ('Drop 1', 'Bass Instrumental', 'Main Drop', 'Main Drop II', 'Final Instrumental'):
                    for k, st in enumerate((1, 3)):
                        place('hat', SHAKER[(beat + k) % 4], bt(bar, beat * 4 + st), 0.32 + 0.08 * k, pan=-0.35)
                    if sec in ('Main Drop', 'Main Drop II'):
                        place('hat', HAT_C[beat % 4], bt(bar, beat * 4), 0.28, pan=-0.2)
        # ---- percussion accents (electronic, on syncopated 16ths)
        if sec in ('Bass Instrumental', 'Main Drop', 'Main Drop II', 'Final Instrumental', 'Drop 1'):
            pat = [(3, 880.0, 0.35, 0.4), (11, 740.0, 0.3, -0.4)]
            if sec in ('Main Drop', 'Main Drop II', 'Bass Instrumental'):
                pat += [(7, 1174.7, 0.22, 0.5), (14, 587.3, 0.26, -0.5)]
            for st, f, g, p in pat:
                place('perc', PERC[f], bt(bar, st), g, pan=p)
                EVENTS['perc'].append(round(bt(bar, st), 4))
            if bar % 2 == 1:
                place('perc', RIM, bt(bar, 15), 0.3, pan=0.3)
        # ---- phrase-end fills in drops (last bar of each 8)
        if sec in ('Drop 1', 'Bass Instrumental', 'Main Drop', 'Main Drop II') and (bar - sec_start(bar)) % 8 == 7:
            for k, st in enumerate((12, 13, 14, 15)):
                place('clap', CLAP, bt(bar, st), 0.35 + 0.12 * k)
            place('perc', PERC[1174.7], bt(bar, 14.5), 0.3)

    # ---- crashes / impacts / reverse swells
    for bar in (20, 28, 56, 64, 72):
        place('fx', CRASH, bt(bar), 0.55)
        EVENTS['crash'].append(round(bt(bar), 4))
    for bar in (20, 56):
        place('fx', IMPACT, bt(bar), 0.9)
        EVENTS['impact'].append(round(bt(bar), 4))
    place('fx', IMPACT, bt(36), 0.55)
    place('fx', IMPACT, bt(4), 0.35)
    EVENTS['impact'] += [round(bt(36), 4), round(bt(4), 4)]
    for bar in (20, 28, 36, 56, 64):
        place('fx', REVC, bt(bar) - REVC.shape[0] / SR, 0.45 if bar in (20, 56) else 0.3)
    place('fx', I.downlifter(4 * BEAT), bt(36), 0.35)
    place('fx', I.downlifter(4 * BEAT, 2), bt(20), 0.25)
    place('fx', I.downlifter(4 * BEAT, 3), bt(56), 0.25)
    sd = I.sub_drop(2.4)
    place('sub', stereo(sd), bt(80), 0.6)
    place('sub', stereo(sd), bt(4), 0.25)

    # ---- snare rolls + risers
    def roll(bar0, bars, gain=0.6):
        hits = []
        for b in range(bars):
            frac = b / bars
            if bars >= 8:
                step = 4 if b < 2 else 2 if b < 4 else 1 if b < 7 else 0.5
            else:
                step = 2 if b < 1 else 1 if b < 3 else 0.5
            s = 0.0
            while s < 16 - 1e-9:
                if (bar0 + b) in (19, 55) and s >= 12:
                    break      # the last beat before the drop is the breath
                hits.append(bt(bar0 + b, s))
                s += step
        T = hits[-1] - hits[0] + 1e-6
        for t in hits:
            p = (t - hits[0]) / T
            semis = 9.0 * p ** 1.3
            n = int(SNR.shape[0] / 2 ** (semis / 12))
            sig = np.interp(np.linspace(0, SNR.shape[0] - 1, n), np.arange(SNR.shape[0]), SNR)
            sig = filt(sig, 'hp', 200 + 1800 * p)
            place('roll', sig, t, gain * (0.25 + 0.75 * p ** 1.4), pan=0.0)
            EVENTS['snare'].append(round(t, 4))
    roll(16, 4, 0.55)
    roll(48, 8, 0.6)
    place('fx', I.noise_riser(4 * BAR - BEAT, seed=1), bt(16), 0.42)
    place('fx', I.noise_riser(8 * BAR - BEAT, seed=2), bt(48), 0.45)
    place('fx', I.pitch_riser(4 * BAR - BEAT, 55, 91, seed=3), bt(52), 0.22)
    place('fx', I.noise_riser(2 * BAR, 400, 6000, seed=4), bt(2), 0.18)     # intro swell into the vocal
    place('fx', I.noise_riser(2 * BAR, 300, 8000, seed=5), bt(34), 0.28)    # into the break
    EVENTS['riser'] += [[round(bt(16), 4), round(bt(20) - BEAT, 4)], [round(bt(48), 4), round(bt(56) - BEAT, 4)]]


# ============================================================================ bass
PAT_A = [[(2, 1, 0, 0), (3, 1, 12, 0), (6, 1, 0, 0), (7, 1, 12, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (6, 1, 7, 0), (7, 1, 10, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (6, 1, 0, 0), (7, 1, 12, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (5, 1, 7, 0), (6, 2, 12, -12)]]
PAT_A2 = [[(2, 1, 0, 0), (3, 1, 12, 0), (5, 1, 12, 0), (6, 1, 0, 0), (7, 1, 12, 0)],
          [(2, 1, 0, 0), (3, 1, 12, 0), (6, 1, 7, 0), (7, 1, 10, 0)],
          [(2, 1, 0, 0), (3, 1, 12, 0), (5, 1, 12, 0), (6, 1, 0, 0), (7, 1, 12, 0)],
          [(2, 1, 0, 0), (3, 1, 12, 0), (4, 1, 7, 0), (5, 1, 12, 0), (6, 2, 19, -19)]]
PAT_B = [[(2, 1, 0, 0), (3, 1, 12, 0), (5, 1, 12, 0), (6, 1, 0, 0), (7, 1, 19, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (6, 1, 7, 0), (7, 1, 10, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (5, 1, 12, 0), (6, 1, 0, 0), (7, 1, 19, 0)],
         [(2, 1, 0, 0), (3, 1, 12, 0), (4, 1, 7, 0), (5, 1, 12, 0), (6, 2, 24, -24)]]
PAT_B2_LAST = [(2, 2, 0, 0), (4, 1, 12, 0), (6, 2, 7, -7)]
PAT_BUILD = [[(2, 2, 0, 0), (6, 2, 0, 0)]] * 4

BASS_NOTES = []   # (t, dur, midi_mid, slide, bend, gain, section)


def bass_line():
    for slot in range(N_SLOTS):
        bar = slot // 2
        sec = section(bar)
        r = slot // 4
        s4 = slot % 4
        if sec in ('Drop 1',):
            pat = PAT_A[s4]
        elif sec in ('Main Drop', 'Main Drop II'):
            pat = PAT_A2[s4]
        elif sec == 'Bass Instrumental' or (sec == 'Final Instrumental' and bar < 76):
            pat = PAT_B2_LAST if (s4 == 3 and r % 2 == 1) else PAT_B[s4]
        elif sec == 'Final Instrumental':
            pat = PAT_A[s4] if bar < 78 else PAT_BUILD[0]
        elif sec == 'Build Passage' or (sec == 'Build-up 1' and bar < 19) or (sec == 'Build-up 2' and bar >= 52 and bar < 55):
            pat = PAT_BUILD[s4]
        else:
            continue
        root = bass_mid(CH[chord_at_slot(slot)][0])
        for (st, ln, iv, bend) in pat:
            t = slot_t(slot) + st * S16
            if bar == 79 and st >= 0 and s4 >= 2:
                continue
            BASS_NOTES.append((t, ln * S16 * 0.92, root + iv, root, bend, 1.0, sec))


def render_bass():
    sub_notes = []
    for i, (t, d, m, root, bend, g, sec) in enumerate(BASS_NOTES):
        if not allowed(t):
            continue
        bright = 1.0 if sec in ('Main Drop', 'Main Drop II', 'Bass Instrumental') else 0.85
        if sec in ('Build Passage', 'Build-up 1', 'Build-up 2'):
            bright = 0.6
        x = I.slap_bass_note(m, d, None, bend, seed=i % 7, bright=bright)
        place('bass', x, t, 0.55 * g)
        # sub follows the root register (one octave under the slap root, octave pops stay in the mid layer)
        # the sub stays on the slot root (clean fundament); only the slap layer jumps and dives
        sub_notes.append((t, d, root, None, 0.0))
        EVENTS['bass'].append([round(t, 4), round(d, 4), int(m), float(bend)])
    sub = I.sub_line(sub_notes, TOTAL)
    TR['sub'] = track('sub') + stereo(sub) * 0.5


# ============================================================================ harmony instruments
def pads():
    for slot in range(N_SLOTS):
        bar = slot // 2
        sec = section(bar)
        if sec in ('Tail',):
            continue
        name = chord_at_slot(slot)
        if bar >= 82:
            name = 'Gm'
        voicing = CH[name][1]
        dur = 2 * BEAT
        g = {'Atmospheric Intro': 0.55, 'Vocal Intro': 0.5, 'Build Passage': 0.5, 'Build-up 1': 0.55,
             'Drop 1': 0.42, 'Bass Instrumental': 0.32, 'Emotional Break': 0.6, 'Build-up 2': 0.5,
             'Main Drop': 0.45, 'Main Drop II': 0.45, 'Final Instrumental': 0.4, 'Outro': 0.55}[sec]
        att = 0.5 if sec in ('Atmospheric Intro', 'Emotional Break', 'Outro') else 0.06
        rel = 1.4 if bar >= 82 else 0.5
        if bar == 83 and slot % 2 == 1:
            continue
        if bar == 83:
            dur = BAR
            rel = 2.5
        x = I.pad_chord(voicing + [voicing[0] + 12], dur, seed=slot % 5, bright=3000.0, attack=att, release=rel)
        place('pad', x, slot_t(slot), g)


def piano():
    for slot in range(N_SLOTS):
        bar = slot // 2
        sec = section(bar)
        if sec not in ('Vocal Intro', 'Emotional Break', 'Outro', 'Atmospheric Intro'):
            continue
        if sec == 'Atmospheric Intro' and bar < 2:
            continue
        name = chord_at_slot(slot)
        if bar >= 82:
            name = 'Gm'
        pc, voicing = CH[name]
        t = slot_t(slot)
        top = [v + 12 for v in voicing[1:]]
        bassn = 31 + ((pc - 7) % 12) + 12   # G2..F#3
        vel = 0.75 if sec == 'Emotional Break' else 0.6
        for k, m in enumerate(top):
            place('piano', I.epiano_note(m, 2 * BEAT * 0.95, vel, seed=slot * 5 + k), t + k * 0.006, 0.28, pan=-0.25 + 0.17 * k)
        place('piano', I.epiano_note(bassn, 2 * BEAT * 0.95, vel, seed=slot), t, 0.32, pan=0.0)
        # gentle re-strike of the top two notes on the 'and' of beat 2 (movement, not busy)
        if sec in ('Vocal Intro', 'Emotional Break') and bar < 83:
            for k, m in enumerate(top[-2:]):
                place('piano', I.epiano_note(m, BEAT, vel * 0.55, seed=slot * 7 + k), t + 6 * S16, 0.17, pan=0.2 - 0.3 * k)
        if bar == 83:
            break


ARP_ORDER = [0, 1, 2, 3, 2, 1, 3, 1]


def plucks():
    for slot in range(N_SLOTS):
        bar = slot // 2
        sec = section(bar)
        on = sec in ('Atmospheric Intro', 'Build Passage', 'Build-up 1') or (sec == 'Emotional Break' and bar >= 42) \
            or (sec == 'Build-up 2' and bar < 52)
        if not on:
            continue
        if bar in (19, 55):
            continue
        voicing = CH[chord_at_slot(slot)][1]
        notes = [v + 12 for v in voicing]
        for st in range(8):
            m = notes[ARP_ORDER[st]]
            t = slot_t(slot) + st * S16
            prog = 0.5
            if sec == 'Build-up 1':
                prog = 0.5 + 0.5 * (bar - 16) / 4
            if sec == 'Atmospheric Intro':
                prog = 0.25 + 0.2 * bar / 4
            x = I.pluck(m, S16 * 0.9, seed=st, bright=prog)
            g = 0.2 if sec != 'Emotional Break' else 0.13
            place('pluck', x, t, g * (1.0 if st % 2 == 0 else 0.72), pan=0.3 * np.sin(st * 0.8))


MELODY_A = [(0, 2, 74), (3, 1, 77), (4, 3, 79), (7, 1, 77), (8, 2, 74), (10, 2, 72), (12, 4, 74),
            (16, 2, 72), (19, 1, 74), (20, 3, 77), (23, 1, 74), (24, 2, 75), (26, 2, 74), (28, 2, 70), (30, 2, 72)]
MELODY_B = MELODY_A[:11] + [(24, 2, 79), (26, 2, 77), (28, 4, 74)]


def leads():
    for r in range(N_BARS // 2):
        bar = r * 2
        sec = section(bar)
        mel = MELODY_A if r % 2 == 0 else MELODY_B
        if sec == 'Bass Instrumental':
            for (st, ln, m) in mel:
                t = r * CYC + st * S16
                place('pluck', I.pluck(m, ln * S16, seed=st, bright=0.9, decay=0.22), t, 0.22, pan=0.0)
                EVENTS['lead'].append([round(t, 4), round(ln * S16, 4), m])
        elif sec in ('Main Drop II',) or (sec == 'Final Instrumental' and bar < 78):
            for (st, ln, m) in mel:
                t = r * CYC + st * S16
                d = ln * S16 * 0.9
                place('lead', I.lead_note(m, d, seed=st), t, 0.2)
                place('pluck', I.pluck(m + 12, ln * S16, seed=st + 3, bright=1.0, decay=0.2), t, 0.14)
                EVENTS['lead'].append([round(t, 4), round(d, 4), m])
        elif sec == 'Main Drop':
            # offbeat chord stabs under the vocal hook (energy without masking the words)
            for s4 in range(4):
                slot = r * 4 + s4
                voicing = CH[chord_at_slot(slot)][1]
                for st in (2, 6):
                    t = slot_t(slot) + st * S16
                    for k, m in enumerate(voicing[1:]):
                        place('lead', I.lead_note(m + 12, S16 * 1.2, seed=k + st, voices=5), t, 0.055)


# ============================================================================ vocals
VOX_BLOCKS = [
    # (orig start guess, orig end guess, orig cycle, remix cycle, role)
    # the original's first hook (2.4-12.5 s) is a deliberately telephone-filtered take, so the intro
    # uses the full-band take of the last chorus (same lyric) and opens it with its own filter ride
    (98.40, 111.95, 28, 2, 'Hook (intro)', 0.25),
    (44.00, 63.95, 12, 8, 'Post-Hook + Hook B', 0.08),
    (64.50, 112.50, 18, 18, 'Bridge + Verse 2 + Hook C', 1.2),
]
CHOPS = [
    # (orig start, orig end, remix time, gain, name)
    (101.38, 103.50, 28, 0.75, '365 Tage'),
]


def build_vocal():
    st = V.load_stretched()
    f = V.STRETCH
    mono_orig = st.mean(axis=1)
    env_t, env_db = V.envelope(mono_orig)   # in stretched time
    env_t_orig = env_t / f
    lead = np.zeros((TOTAL, 2))
    blocks = []
    for (o0, o1, kc, rc, role, fo) in VOX_BLOCKS:
        c0 = V.find_cut(env_t_orig, env_db, o0, 0.12)
        c1 = V.find_cut(env_t_orig, env_db, o1, 0.15) if o1 < 112 else o1
        a = int(c0 * f * SR); b = int(c1 * f * SR)
        seg = st[a:b].copy()
        seg = D.fade(seg, 0.012, fo)
        t_remix = rc * CYC + (c0 - V.orig_cycle(kc)) * f
        if allowed(t_remix):
            pa = int(round(t_remix * SR)); pb = min(TOTAL, pa + seg.shape[0])
            if VARIANT == 'preview':
                cut = int(PREVIEW_CUT * SR)
                pb = min(pb, cut)
            lead[pa:pb] += seg[: pb - pa]
        blocks.append({'role': role, 'orig': [round(c0, 3), round(c1, 3)],
                       'remix': [round(t_remix, 3), round(t_remix + seg.shape[0] / SR, 3)]})
    EVENTS['vocal_blocks'] = blocks
    log('vocal blocks', blocks)

    # chops of existing words ("365 Tage") as tags in the instrumental parts, groove-locked
    chop_src = {}
    for (o0, o1, kc, g, name) in CHOPS:
        c0 = V.find_cut(env_t_orig, env_db, o0, 0.1)
        c1 = V.find_cut(env_t_orig, env_db, o1, 0.1)
        seg = D.fade(st[int(c0 * f * SR): int(c1 * f * SR)].copy(), 0.008, 0.12)
        chop_src[name] = (seg, (c0 - V.orig_cycle(kc)) * f)   # metric offset inside its cycle
    chops = np.zeros((TOTAL, 2))
    seg, off = chop_src['365 Tage']
    chop_times = []
    for r in (6, 14, 16, 35, 37):    # build passage, bass instrumental, final instrumental (never over a sung line)
        t = r * CYC + off
        if allowed(t):
            chop_times.append(t)
            a = int(t * SR); b = min(TOTAL, a + seg.shape[0])
            chops[a:b] += seg[: b - a]
    outro_t = 40 * CYC + off
    a = int(outro_t * SR); b = min(TOTAL, a + seg.shape[0])
    if allowed(outro_t):
        chops[a:b] += seg[: b - a] * 0.9
        chop_times.append(outro_t)
    EVENTS['chops'] = [round(t, 4) for t in chop_times]
    return lead, chops


def vocal_bus(lead, chops):
    log('vocal chain')
    clean = V.spectral_gate(lead)
    v = V.chain(clean)
    a, b = int(bt(3.5) * SR), int(bt(10.5) * SR)
    tt = np.arange(b - a) / SR + bt(3.5)
    p = np.clip((tt - bt(4)) / (bt(10) - bt(4)), 0, 1)
    cut = 4200.0 * (19500.0 / 4200.0) ** (p ** 1.4)
    seg = D.svf_st(v[a:b], cut, 0.05, 0)
    xf = np.ones(b - a); n = int(0.05 * SR); xf[-n:] = np.linspace(1, 0, n)
    v[a:b] = seg * xf[:, None] + v[a:b] * (1 - xf[:, None])
    # doubles only where the hook needs width: drops and the hook end
    dbl = V.doubler(v)
    gate = np.zeros(TOTAL)
    for a, b in ((20, 28), (56, 64)):
        gate[int(bt(a) * SR): int(bt(b) * SR)] = 1.0
    gate = np.convolve(gate, np.hanning(int(0.08 * SR)) / (0.04 * SR), mode='same')
    v_dbl = dbl * gate[:, None] * db(-11.0)
    # chops: band-passed, chain, wide
    c = V.chain(V.spectral_gate(chops)) if np.any(chops) else chops
    c = filt(filt(c, 'hp', 300.0), 'lp', 8000.0)
    c = D.width(c, 1.3)
    return v, v_dbl, c


# ============================================================================ mix
def duck(total, times, depth_db, release, curve=2.2, hold=0.004, att_ms=1.5):
    g = np.ones(total)
    depth = 1 - db(-depth_db)
    nrel = int(release * SR)
    nh = int(hold * SR)
    shape = 1 - depth * (1 - np.linspace(0, 1, nrel)) ** curve
    shape = np.concatenate([np.full(nh, 1 - depth), shape])
    att = int(att_ms * 1e-3 * SR)
    for t in times:
        a = int(t * SR) - att
        if a < 0:
            continue
        ramp = np.linspace(1, 1 - depth, att)
        b = min(total, a + att)
        g[a:b] = np.minimum(g[a:b], ramp[: b - a])
        b2 = min(total, b + len(shape))
        g[b:b2] = np.minimum(g[b:b2], shape[: b2 - b])
    return g


# macro dynamics (dB per bar position): quieter intro/break, rising build-ups, the main drop on top
RIDE = [(0, -5.0), (4, -3.5), (12, -2.5), (16, -2.2), (19.99, -1.3), (20, -0.6), (35.99, -0.6), (36, -3.8),
        (47.99, -3.2), (48, -3.0), (55.99, -1.0), (56, 0.0), (79.99, -0.3), (80, -3.0), (90, -3.0)]


def automation(points):
    """points: list of (time_s, value) -> per-sample array (linear in log domain for positive values)."""
    ts = np.array([p[0] for p in points]); vs = np.log(np.array([p[1] for p in points]))
    return np.exp(np.interp(np.arange(TOTAL) / SR, ts, vs))


def mix(stems_out=None, with_vocals=True):
    log('mixing')
    k = TR['kick']
    kt = sorted(set(KICK_TIMES))
    d_bass = duck(TOTAL, kt, 30.0, 0.16, 1.6, att_ms=3.0)
    d_sub = duck(TOTAL, kt, 40.0, 0.20, 1.4, att_ms=5.0)
    d_pad = duck(TOTAL, kt, 9.0, 0.30, 2.0)
    d_lead = duck(TOTAL, kt, 5.0, 0.22, 2.0)
    d_fx = duck(TOTAL, kt, 4.0, 0.25, 2.0)

    # ---- drum bus
    kick = eq(k, [('hp', 30.0, 0.7)]) * db(G['kick'])
    clap = eq(TR.get('clap', np.zeros((TOTAL, 2))), [('hp', 250.0, 0.7), ('peak', 2200.0, 1.0, 1.5)]) * db(G['clap'])
    hats = eq(TR.get('hat', np.zeros((TOTAL, 2))), [('hp', 5500.0, 0.7), ('highshelf', 12000.0, 0.7, -1.0)]) * db(G['hats'])
    perc = eq(TR.get('perc', np.zeros((TOTAL, 2))), [('hp', 400.0, 0.7)]) * db(G['perc'])
    roll = TR.get('roll', np.zeros((TOTAL, 2))) * db(G['roll'])
    tops = D.compress(clap + hats + perc + roll, -18.0, 2.5, 0.003, 0.08, makeup_db=1.0)

    # ---- bass bus: slap layer + sub, mono sub, controlled lows
    bass = TR.get('bass', np.zeros((TOTAL, 2)))
    bass = D.width(bass, 1.0, mono_below=180.0)
    bass = eq(bass, [('hp', 90.0, 0.7), ('peak', 260.0, 0.8, -4.0), ('peak', 1200.0, 1.0, 1.5),
                     ('peak', 2600.0, 1.0, 2.5), ('lp', 10000.0, 0.7)])
    bass = D.compress(bass, -16.0, 3.0, 0.002, 0.06, makeup_db=1.5)
    bass = bass * d_bass[:, None] * db(G['bass'])
    sub = TR.get('sub', np.zeros((TOTAL, 2)))
    sub = filt(sub, 'hp', 30.0, 0.7, order=2)
    sub = sub.mean(axis=1, keepdims=True).repeat(2, axis=1) * d_sub[:, None] * db(G['sub'])

    # ---- music bus
    pad_cut = automation([(0, 700), (bt(4), 2600), (bt(12), 3000), (bt(16), 2500), (bt(20) - 0.01, 9000),
                          (bt(20), 3800), (bt(36), 2400), (bt(48), 1500), (bt(56) - 0.01, 9000), (bt(56), 4200),
                          (bt(76), 4200), (bt(80), 1800), (bt(84), 600), (TOTAL / SR, 500)])
    pad = D.svf_st(TR.get('pad', np.zeros((TOTAL, 2))), pad_cut, 0.1, 0)
    pad = D.chorus(pad, 2.0, 11.0, 0.35, 0.35)
    pad = D.width(pad, 1.35, mono_below=250.0)
    pad = eq(pad, [('hp', 200.0, 0.7), ('peak', 450.0, 1.0, -2.0), ('peak', 2800.0, 1.2, -1.5)])
    pad = pad * d_pad[:, None] * db(G['pad'])

    piano = TR.get('piano', np.zeros((TOTAL, 2)))
    piano = eq(piano, [('hp', 90.0, 0.7), ('peak', 300.0, 1.0, -2.0), ('peak', 550.0, 1.0, -3.0),
                       ('highshelf', 6000.0, 0.7, 1.5)])
    piano = D.compress(piano, -20.0, 2.0, 0.01, 0.2) * db(G['piano'])

    pl_cut = automation([(0, 1200), (bt(4), 2000), (bt(12), 1500), (bt(16), 2200), (bt(19.75), 9000),
                         (bt(28), 6000), (bt(36), 6000), (bt(42), 2500), (bt(48), 2000), (bt(52), 4500),
                         (bt(56), 9000), (TOTAL / SR, 9000)])
    pluck = D.svf_st(TR.get('pluck', np.zeros((TOTAL, 2))), pl_cut, 0.15, 0)
    pluck = eq(pluck, [('hp', 250.0, 0.7)]) * d_lead[:, None] * db(G['pluck'])
    lead = TR.get('lead', np.zeros((TOTAL, 2)))
    lead = eq(lead, [('hp', 280.0, 0.7), ('peak', 650.0, 1.0, -1.5), ('peak', 3000.0, 0.8, 2.5),
                     ('highshelf', 10000.0, 0.7, 1.5)])
    lead = D.width(lead, 1.25) * d_lead[:, None] * db(G['lead'])

    fx = TR.get('fx', np.zeros((TOTAL, 2)))
    fx = eq(fx, [('hp', 35.0, 0.7)]) * db(G['fx'])

    # ---- vocals
    if with_vocals:
        v, v_dbl, chops = VOX
        vox = (v + v_dbl) * db(G['vox'])
        vchop = chops * db(G['chops'])
    else:
        vox = np.zeros((TOTAL, 2)); vchop = np.zeros((TOTAL, 2))
    # pads + plucks make room for the voice (sidechain from the dry vocal, gentle)
    if with_vocals:
        vs = filt(VOX[0], 'bp', 2000.0, 0.5)
        pad = D.compress(pad, -30.0, 2.0, 0.01, 0.25, sidechain=vs * 4, mix=0.7)

    # ---- sends: plate for vocals, hall for music, delay throws
    plate = D.make_ir(1.7, 0.028, 0.9, 6500, 1.2, seed=21)
    hall = D.make_ir(3.0, 0.02, 1.3, 5000, 1.3, seed=22)
    room = D.make_ir(0.9, 0.01, 0.6, 7000, 1.0, seed=23)
    log('reverbs')
    vox_send = vox + vchop * 1.4
    v_rev = D.reverb(vox_send * db(-14.0), plate, hp=350.0, lp=7500.0)
    v_dly = D.pingpong(vox_send * db(-17.0), BEAT, 0.32, 400.0, 4500.0)
    # throw on the last word before each drop (delay swell), vocal-ducked so words stay clear
    throw_g = np.zeros(TOTAL)
    for t_a, t_b in ((bt(19) + 6 * S16, bt(20) + 2 * BEAT), (bt(55) + 6 * S16, bt(56) + 2 * BEAT)):
        throw_g[int(t_a * SR): int(t_b * SR)] = 1.0
    throw_g = np.convolve(throw_g, np.hanning(int(0.05 * SR)) / (0.025 * SR), mode='same')
    v_throw = D.pingpong(vox_send * throw_g[:, None] * db(-8.0), 0.75 * BEAT, 0.5, 500.0, 5000.0)
    dly_bus = D.compress(v_dly + v_throw, -40.0, 3.0, 0.01, 0.3, sidechain=vox * 3)
    music_rev = D.reverb((pad * 0.5 + piano * 0.9 + pluck * 0.9 + lead * 0.6) * db(-13.0), hall, hp=450.0, lp=7000.0)
    music_dly = D.pingpong((pluck + lead * 0.6) * db(-14.0), 0.75 * BEAT, 0.3, 500.0, 6000.0)
    clap_rev = D.reverb(clap * db(-12.0), room, hp=500.0, lp=8000.0)
    revs = (music_rev * d_fx[:, None] + clap_rev + music_dly * d_fx[:, None])

    if with_vocals:
        win = {'Drop 1': (bt(20), bt(28)), 'Main Drop II': (bt(64), bt(72)), 'Break': (bt(38), bt(46)), 'VoxIntro': (bt(4), bt(12))}
        parts = {'kick': kick, 'clap': clap, 'hats': hats, 'perc': perc, 'bass': bass, 'sub': sub, 'pad': pad,
                 'piano': piano, 'pluck': pluck, 'lead': lead, 'fx': fx, 'vox': vox, 'chops': vchop,
                 'v_rev': v_rev, 'v_dly': dly_bus, 'm_rev': revs}
        np.savez('build/parts_drop1.npz', **{k: v[int(bt(20) * SR): int(bt(28) * SR)].astype(np.float32) for k, v in parts.items()})
        np.savez('build/parts_break.npz', **{k: v[int(bt(38) * SR): int(bt(46) * SR)].astype(np.float32) for k, v in parts.items()})
        np.savez('build/parts_drop2b.npz', **{k: v[int(bt(64) * SR): int(bt(72) * SR)].astype(np.float32) for k, v in parts.items()})
        print('  element RMS dBFS   ' + ' '.join(f'{w:>12s}' for w in win))
        for nm, x in parts.items():
            vals = []
            for w, (a, b) in win.items():
                seg = x[int(a * SR): int(b * SR)]
                vals.append(20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9))
            print(f'  {nm:8s}          ' + ' '.join(f'{v:12.1f}' for v in vals))
    buses = {
        'drums': kick + tops,
        'bass': bass + sub,
        'music': pad + piano + pluck + lead + revs,
        'fx': fx * d_fx[:, None],
        'vocals': vox + vchop + v_rev + dly_bus,
    }
    ride = np.interp(np.arange(TOTAL) / SR, *zip(*[(bt(b), g) for b, g in RIDE]))
    ride = db(ride)[:, None]
    buses = {k: v * ride for k, v in buses.items()}
    total = sum(buses.values())
    return total, buses


def master(x, pre_gain_db):
    """Master chain: tilt EQ, glue compression, low-end mono, soft clip, true-peak limiter."""
    x = x * db(pre_gain_db)
    x = eq(x, [('hp', 24.0, 0.7), ('lowshelf', 70.0, 0.7, 0.8), ('peak', 320.0, 0.8, -0.8),
               ('peak', 2800.0, 1.0, -0.5), ('highshelf', 11000.0, 0.7, 1.2)])
    x = D.width(x, 1.05, mono_below=110.0)
    x = D.compress(x, -10.0, 1.6, 0.03, 0.18, knee_db=8.0, rms=True)
    x = D.softclip(x, ceiling=db(-0.4), knee=0.82)
    x = D.limiter(x, ceiling_db=-1.25, look_ms=2.0, rel_ms=90.0)
    return x


def preview_ending():
    """Preview only: the bar-28 downbeat lands (kick, crash, impact, Gm chord, sub) and rings out."""
    t = PREVIEW_CUT
    kick_at(t, 1.0, keep=True)
    place('fx', CRASH, t, 0.55, keep=True)
    place('fx', IMPACT, t, 0.7, keep=True)
    x = I.pad_chord(CH['Gm'][1] + [67], BEAT, seed=2, bright=3000.0, attack=0.01, release=1.6)
    place('pad', x, t, 0.5, keep=True)
    place('bass', I.slap_bass_note(43, BEAT * 1.5, None, -12, seed=1, bright=1.0), t + 2 * S16, 0.55, keep=True)
    sub = I.sub_line([(t + 2 * S16, BEAT * 1.5, 43, None, 0.0)], TOTAL)
    TR['sub'] = track('sub') + stereo(sub) * 0.5
    EVENTS['ending'] = round(t, 4)


def main():
    global VOX
    log('variant', VARIANT)
    if VARIANT == 'preview':
        preview_ending()
    drums()
    log('drums done')
    bass_line(); render_bass()
    log('bass done', len(BASS_NOTES), 'notes')
    pads(); log('pads done')
    piano(); log('piano done')
    plucks(); leads(); log('plucks/leads done')
    import os
    cache = f'build/vox_{VARIANT}.npz'
    lead_raw, chop_raw = build_vocal()
    if os.path.exists(cache) and not os.environ.get('NOVOXCACHE'):
        z = np.load(cache)
        VOX = (z['v'].astype(np.float64), z['d'].astype(np.float64), z['c'].astype(np.float64))
        log('vocal bus from cache')
    else:
        VOX = vocal_bus(lead_raw, chop_raw)
        os.makedirs('build', exist_ok=True)
        np.savez(cache, v=VOX[0].astype(np.float32), d=VOX[1].astype(np.float32), c=VOX[2].astype(np.float32))
    full, buses = mix()
    inst, _ = mix(with_vocals=False)
    out = 'build/'
    import os
    os.makedirs(out, exist_ok=True)
    peak = np.max(np.abs(full))
    log('premaster peak', round(20 * np.log10(peak), 2), 'dBFS, LUFS', round(D.lufs(full), 2))
    if VARIANT == 'full':
        # find pre-gain so the master lands near the target integrated loudness
        target = -9.3
        g = target - D.lufs(full) + 1.0
        for it in range(3):
            m = master(full, g)
            L = D.lufs(m)
            log(f'  master pass {it}: gain {g:.2f} -> {L:.2f} LUFS, TP {D.true_peak_db(m):.2f} dBTP')
            if abs(L - target) < 0.25:
                break
            g += (target - L) * 1.1
        json.dump({'pre_gain_db': g}, open(out + 'master_gain.json', 'w'))
    else:
        g = json.load(open(out + 'master_gain.json'))['pre_gain_db']
        m = master(full, g)
    mi = master(inst, g)
    m = D.fade(m, 0.0, 1.5); mi = D.fade(mi, 0.0, 1.5)
    sf.write(out + f'{VARIANT}_master.wav', m.astype(np.float32), SR, subtype='FLOAT')
    sf.write(out + f'{VARIANT}_instrumental.wav', mi.astype(np.float32), SR, subtype='FLOAT')
    sf.write(out + f'{VARIANT}_premaster.wav', full.astype(np.float32), SR, subtype='FLOAT')
    if VARIANT == 'full':
        for name, b in buses.items():
            sf.write(out + f'bus_{name}.wav', b.astype(np.float32), SR, subtype='FLOAT')
    EVENTS['bpm'] = BPM
    EVENTS['bar'] = BAR
    EVENTS['sections'] = [[n, round(bt(a), 4), round(bt(b), 4)] for n, a, b in SECTIONS]
    json.dump(EVENTS, open(out + f'{VARIANT}_events.json', 'w'), indent=0)
    log('done. LUFS', round(D.lufs(m), 2), 'TP', round(D.true_peak_db(m), 2))


if __name__ == '__main__':
    main()
