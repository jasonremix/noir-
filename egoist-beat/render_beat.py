#!/usr/bin/env python3
"""
Egoist – emotionaler Piano-Beat
75 BPM (Half-Time-Feel, im DAW auch als 150 BPM nutzbar) · F-Moll · 68 Takte + Ausklang

Rendert den kompletten Beat reproduzierbar (gleicher Seed = gleiches Ergebnis):
  * Piano, Streicher, Chor  -> MIDI -> FluidSynth (FluidR3_GM.sf2)
  * 808, Kick, Snare/Clap, Hi-Hats, Crash, Riser, Vinyl-Knistern -> in numpy synthetisiert
  * Mix (Hall, Sidechain, leichtes Tape-Leiern, Filterfahrten) + Master (Limiter, ca. -10 LUFS)

  python3 render_beat.py            # exports/: WAV, MP3, MIDI  +  arrangement.json
  python3 render_beat.py --stems    # zusaetzlich Einzelspuren nach out/stems/

Benoetigt: numpy, scipy, mido, fluidsynth, ffmpeg und FluidR3_GM.sf2 (apt: fluid-soundfont-gm)
"""
import argparse
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

import mido
import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d

HERE = Path(__file__).resolve().parent
SR = 44100
BPM = 75
BEAT = 60.0 / BPM            # 0.8 s
BAR = 4 * BEAT               # 3.2 s
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
TARGET_LUFS = -10.0
CEILING_DB = -1.5
SEED = 7
NAME = 'Egoist_Beat_75BPM_Fm'

# --------------------------------------------------------------------------- harmony

_PC = {'C': 0, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'Gb': 6, 'G': 7,
       'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}


def m(name):
    """'Eb4' -> MIDI note number (C4 = 60)."""
    pc, octv = re.fullmatch(r'([A-G]b?)(-?\d)', name).groups()
    return 12 * (int(octv) + 1) + _PC[pc]


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


# 4-Takt-Loop (16 Beats): Fm9 | Dbmaj9 | Abmaj7  Eb/G | Bbm9  C7sus4 C7b9
# (start, laenge, name, bass, arpeggio-toene, pad-voicing, 808-grundton)
LOOP = [
    (0, 4, 'Fm9', 'F2', ['F3', 'C4', 'Eb4', 'Ab4'], ['F3', 'Ab3', 'C4', 'Eb4', 'G4'], 'F1'),
    (4, 4, 'Dbmaj9', 'Db2', ['Ab3', 'C4', 'Eb4', 'F4'], ['Db3', 'F3', 'Ab3', 'C4', 'Eb4'], 'Db2'),
    (8, 2, 'Abmaj7', 'Ab1', ['Ab3', 'C4', 'Eb4', 'G4'], ['Ab2', 'Eb3', 'G3', 'C4', 'Eb4'], 'Ab1'),
    (10, 2, 'Eb/G', 'G1', ['G3', 'Bb3', 'Eb4', 'G4'], ['G2', 'Eb3', 'G3', 'Bb3', 'Eb4'], 'G1'),
    (12, 2, 'Bbm9', 'Bb1', ['F3', 'Ab3', 'C4', 'Db4'], ['Bb2', 'F3', 'Ab3', 'C4', 'Db4'], 'Bb1'),
    (14, 1, 'C7sus4', 'C2', ['G3', 'Bb3', 'C4', 'F4'], ['C3', 'G3', 'Bb3', 'C4', 'F4'], 'C2'),
    (15, 1, 'C7b9', 'C2', ['G3', 'Bb3', 'Db4', 'E4'], ['C3', 'G3', 'Bb3', 'Db4', 'E4'], 'C2'),
]


def chord_at(beat_in_loop):
    for seg in LOOP:
        if seg[0] <= beat_in_loop < seg[0] + seg[1]:
            return seg
    return LOOP[-1]


# Hauptmotiv (Piano-Melodie). "Frage" endet mit Auftakt zurueck in den Loop,
# "Antwort" endet auf dem Leitton E, der nach F aufloest.
_MEL_BARS_1_3 = [
    (0, 1.5, 'Eb5', 84), (1.5, 0.5, 'F5', 72), (2, 1, 'G5', 86), (3, 0.5, 'F5', 70), (3.5, 0.5, 'Eb5', 68),
    (4, 1.5, 'F5', 82), (5.5, 0.5, 'Eb5', 70), (6, 1.5, 'C5', 78), (7.5, 0.5, 'Ab4', 64),
    (8, 1, 'C5', 76), (9, 1, 'Eb5', 80), (10, 1.5, 'Bb4', 74), (11.5, 0.5, 'G4', 62),
]
MEL_Q = _MEL_BARS_1_3 + [
    (12, 0.5, 'Ab4', 70), (12.5, 0.5, 'Bb4', 72), (13, 1, 'Db5', 82), (14, 1, 'C5', 74),
    (15, 0.75, 'Db5', 70), (15.75, 0.25, 'C5', 60),
]
MEL_A = _MEL_BARS_1_3 + [
    (12, 0.5, 'Ab4', 70), (12.5, 0.5, 'Bb4', 72), (13, 1, 'C5', 78), (14, 0.5, 'Bb4', 70),
    (14.5, 0.5, 'G4', 66), (15, 1, 'E4', 72),
]
# leise Gegenstimme fuer die zweite Haelfte von Part 2
COUNTER = [(0, 2, 'G5'), (2, 2, 'Eb5'), (4, 2, 'F5'), (6, 2, 'C5'),
           (8, 2, 'Eb5'), (10, 2, 'Bb4'), (12, 2, 'Db5'), (14, 2, 'C5')]

# --------------------------------------------------------------------------- arrangement

SECTIONS = [  # (anzeige-name, takte, modus)
    ('Intro', 4, 'intro'),
    ('Hook', 8, 'hook'),
    ('Part 1', 16, 'verse1'),
    ('Hook', 8, 'hook'),
    ('Part 2', 16, 'verse2'),
    ('Bridge', 4, 'bridge'),
    ('Hook', 8, 'hook3'),
    ('Outro', 4, 'outro'),
]


def build_sections():
    out, b = [], 0
    for name, bars, mode in SECTIONS:
        out.append(dict(name=name, bars=bars, mode=mode, start_beat=4 * b, end_beat=4 * (b + bars)))
        b += bars
    return out


SECS = build_sections()
END_BEAT = SECS[-1]['end_beat']          # Schlussakkord kommt hier
FINAL_BEATS = 7                          # Laenge des Schlussakkords
TOTAL_SEC = END_BEAT * BEAT + FINAL_BEATS * BEAT + 4.0


# --------------------------------------------------------------------------- MIDI parts

class Part:
    def __init__(self, name, program, channel):
        self.name, self.program, self.channel = name, program, channel
        self.notes = []   # [start_beat, dur_beats, pitch, vel]
        self.cc = []      # (beat, controller, value)

    def note(self, t, d, p, v):
        self.notes.append([max(0.0, t), max(0.02, d), int(p), int(np.clip(v, 1, 127))])

    def cleanup(self):
        """Gleiche Tonhoehen duerfen sich nicht ueberlappen (sonst schneidet note_off beide ab)."""
        self.notes.sort(key=lambda n: (n[2], n[0]))
        out = []
        for n in self.notes:
            if out and out[-1][2] == n[2] and n[0] < out[-1][0] + out[-1][1]:
                prev = out[-1]
                if n[0] - prev[0] < 0.04:
                    prev[1] = max(prev[1], n[1])
                    prev[3] = max(prev[3], n[3])
                    continue
                prev[1] = max(0.02, n[0] - prev[0] - 0.01)
            out.append(n)
        self.notes = sorted(out, key=lambda n: n[0])


def gen_parts(rng):
    piano = Part('Piano', 0, 0)
    strings = Part('Strings', 49, 1)
    choir = Part('Choir', 52, 2)

    def hum(t, v, dt=0.008, dv=4.0):
        return t + rng.normal(0, dt), v + rng.normal(0, dv)

    def pnote(t, d, note, v):
        t, v = hum(t, v)
        piano.note(t, d, note, v)

    for sec in SECS:
        mode = sec['mode']
        phrases = sec['bars'] // 4
        for ph in range(phrases):
            P = sec['start_beat'] + 16 * ph
            for (s, L, name, bass, arp, pad, _) in LOOP:
                t0 = P + s
                # Pedal pro Akkord
                piano.cc += [(t0 + 0.03, 64, 127), (t0 + L - 0.05, 64, 0)]
                # Bass (linke Hand)
                bv = {'intro': 56, 'bridge': 52, 'outro': 56}.get(mode, 58)
                pnote(t0, L, m(bass), bv)
                if mode in ('intro', 'bridge', 'outro'):
                    pnote(t0 + 0.01, L, m(bass) + 12, bv - 10)
                # rechte Hand: Arpeggio bzw. gebrochener Akkord in der Bridge
                if mode == 'bridge':
                    for k, nn in enumerate(arp):
                        pnote(t0 + 0.035 * k, L, m(nn), 40 + 2 * k)
                else:
                    pat = [0, 1, 2, 3, 2, 1, 2, 1] if L == 4 else ([0, 1, 2, 3] if L == 2 else [2, 3])
                    base = 44 if mode.startswith('verse') else 48
                    for k in range(int(L * 2)):
                        v = base + (6 if k % 2 == 0 else 0)
                        pnote(t0 + 0.5 * k, 0.47, m(arp[pat[k % len(pat)]]), v)
                # Streicher / Chor
                sv = None
                if mode in ('hook', 'hook3'):
                    sv = 50 if mode == 'hook' else 58
                elif mode == 'bridge':
                    sv = 56
                elif mode == 'outro':
                    sv = 54
                elif mode == 'intro' and s >= 8:
                    sv = 42
                elif mode == 'verse2' and ph >= 2:
                    sv = 36
                if sv:
                    for nn in pad:
                        strings.note(t0, L + 0.02, m(nn), sv)
                if mode in ('bridge', 'hook3', 'outro'):
                    for nn in pad[2:]:
                        choir.note(t0, L + 0.02, m(nn) + 12, 46 if mode == 'bridge' else 40)

            # Melodie
            layers = {
                'intro': [(MEL_Q, 0, 0.86)],
                'hook': [(MEL_Q if ph % 2 == 0 else MEL_A, 0, 1.0)],
                'hook3': [(MEL_Q if ph % 2 == 0 else MEL_A, 0, 1.0), (MEL_Q if ph % 2 == 0 else MEL_A, 12, 0.56)],
                'bridge': [(MEL_Q, 12, 0.74)],
                'outro': [(MEL_A, 0, 0.84)],
            }.get(mode, [])
            for mel, tr, vs in layers:
                for (b, d, nn, v) in mel:
                    pnote(P + b, d * 0.98, m(nn) + tr, v * vs)
            # Verse: kleine Antwort im 4. Takt, in Part 2 zusaetzlich hohe Gegenstimme
            if mode.startswith('verse'):
                for (b, d, nn, v) in [(14, 1, 'C5', 54), (15, 0.75, 'Db5', 52), (15.75, 0.25, 'C5', 44)]:
                    pnote(P + b, d * 0.98, m(nn), v)
                if mode == 'verse2' and ph >= 2:
                    for (b, d, nn) in COUNTER:
                        pnote(P + b, d * 0.98, m(nn) + 12, 44)

    # Schlussakkord F-Moll (add9 als spaeter Glanz oben drauf)
    t = END_BEAT
    piano.cc += [(t + 0.03, 64, 127), (t + FINAL_BEATS, 64, 0)]
    for k, nn in enumerate(['F1', 'F2', 'C3', 'Ab3', 'C4', 'F4', 'Ab4']):
        piano.note(t + 0.02 * k, FINAL_BEATS, m(nn), 60 - k)
    piano.note(t + 1.0, FINAL_BEATS - 1, m('G5'), 40)
    piano.note(t + 1.02, FINAL_BEATS - 1, m('C6'), 36)
    for nn in ['F3', 'Ab3', 'C4', 'G4']:
        strings.note(t, FINAL_BEATS, m(nn), 50)
    # Ausblenden von Streichern/Chor im Outro (Expression CC11)
    o0 = SECS[-1]['start_beat']
    for part in (strings, choir):
        part.cc.append((0.0, 11, 127))
        for i in range(0, int((END_BEAT + FINAL_BEATS - o0) * 4) + 1):
            tb = o0 + i / 4
            k = (tb - o0) / (END_BEAT + FINAL_BEATS - o0)
            part.cc.append((tb, 11, int(round(127 * (1 - k) ** 1.6))))

    for p in (piano, strings, choir):
        p.cleanup()
    return piano, strings, choir


# --------------------------------------------------------------------------- drums / 808 events

PAT808 = {
    'A': [(0, 6), (6, 4), (11, 5)],
    'B': [(0, 3), (3, 6), (10, 3), (13, 3)],
    'C': [(0, 6), (6, 5), (11, 5, 'glide')],
}
PHRASE808 = ['A', 'B', 'A', 'C']
ROLLS = {  # bar-im-4er -> [(beat, art)]
    '16': {0: [], 1: [(3, '32')], 2: [(2, 'trip')], 3: [(3, '32up')]},
    'busy': {0: [(1, 'trip')], 1: [(3, '32')], 2: [(1, '32'), (3, 'trip')], 3: [(2, 'trip'), (3, '64up')]},
}


def gen_drums(rng):
    ev = []      # dicts with t (beats)
    mutes = []   # (from_beat, to_beat): drums + 808 stumm

    def hats_bar(t0, b, style):
        if style is None:
            return
        if style == '8':
            steps = list(range(0, 16, 2)) if b != 3 else list(range(0, 12, 2)) + [12, 13, 14, 15]
            rolls = []
        else:
            steps = list(range(16))
            rolls = ROLLS[style][b]
        roll_beats = {r[0] for r in rolls}
        for st in steps:
            if st // 4 in roll_beats:
                continue
            v = (0.85 if st == 0 else 0.72) if st % 2 == 0 else 0.42
            open_ = (st == 14 and b in (0, 2) and 3 not in roll_beats and style != '8')
            ev.append(dict(t=t0 + st / 4 + rng.normal(0, 0.004), kind='ohat' if open_ else 'hat',
                           vel=v + rng.normal(0, 0.05), pitch=1.0))
        for beat, kind in rolls:
            n = {'32': 8, '32up': 8, 'trip': 6, '64up': 16}[kind]
            for i in range(n):
                k = i / (n - 1)
                ev.append(dict(t=t0 + beat + i / n, kind='hat', vel=0.36 + 0.36 * k,
                               pitch=1.0 + (0.45 * k if kind.endswith('up') else 0.0)))

    for si, sec in enumerate(SECS):
        mode = sec['mode']
        S, E = sec['start_beat'], sec['end_beat']
        drums_on = mode in ('hook', 'hook3', 'verse1', 'verse2')
        nxt = SECS[si + 1]['mode'] if si + 1 < len(SECS) else None

        if mode in ('hook', 'hook3'):
            ev.append(dict(t=S, kind='crash', vel=0.9))
        if nxt in ('hook', 'hook3'):
            ev.append(dict(t=E, kind='revcrash', vel=0.8))
        if mode == 'verse2':
            ev.append(dict(t=S, kind='crash', vel=0.55))

        if drums_on:
            for bar in range(sec['bars']):
                t0 = S + 4 * bar
                b = bar % 4
                # 808 + Kick
                for hit in PAT808[PHRASE808[b]]:
                    st, ln = hit[0], hit[1]
                    seg = chord_at(4 * b + st / 4)
                    note = m(seg[6])
                    glide = None
                    if len(hit) > 2:
                        glide = m('F1')
                    ev.append(dict(t=t0 + st / 4, kind='808', note=note, dur=ln / 4, glide=glide,
                                   vel=1.0 if st == 0 else 0.92))
                    if st in (0, 6, 3):
                        ev.append(dict(t=t0 + st / 4, kind='kick', vel=1.0 if st == 0 else 0.7))
                # Snare/Clap auf 2 und 4
                for st in (4, 12):
                    ev.append(dict(t=t0 + st / 4, kind='snare', vel=1.0))
                if b == 3:
                    ev.append(dict(t=t0 + 15 / 4, kind='snare', vel=0.28))
                if b == 1 and mode in ('verse2', 'hook3'):
                    ev.append(dict(t=t0 + 7 / 4, kind='snare', vel=0.22))
                # Hi-Hats
                if mode == 'verse1':
                    style = '8' if bar < 8 else '16'
                elif mode == 'verse2':
                    style = None if bar < 2 else ('16' if bar < 4 else 'busy')
                elif mode == 'hook3':
                    style = 'busy'
                else:
                    style = '16'
                hats_bar(t0, b, style)

        # Breaks: letzter Beat vor der Hook bzw. Mitte von Part 1
        if mode == 'verse1':
            mutes.append((S + 4 * 8 - 1, S + 4 * 8))
            mutes.append((E - 1, E))
        if mode == 'hook' and nxt == 'verse2':
            mutes.append((E - 0.5, E))

        if mode == 'bridge':
            # Snare-Build im letzten Takt + Riser, letzte 16tel ist Stille
            t0 = E - 4
            for i in range(4):
                ev.append(dict(t=t0 + 0.5 * i, kind='snare', vel=0.25 + 0.05 * i))
            for i in range(4):
                ev.append(dict(t=t0 + 2 + 0.25 * i, kind='snare', vel=0.45 + 0.07 * i))
            for i in range(6):
                ev.append(dict(t=t0 + 3 + 0.125 * i, kind='snare', vel=0.7 + 0.06 * i))
            ev.append(dict(t=E - 8, kind='riser', dur=8 - 0.25, vel=1.0))
            ev.append(dict(t=S, kind='crash', vel=0.5))

        if mode == 'outro':
            ev.append(dict(t=S, kind='crash', vel=0.85))
            ev.append(dict(t=S, kind='kick', vel=1.0))
            ev.append(dict(t=S, kind='808', note=m('F1'), dur=5.0, glide=None, vel=1.0))

    def muted(t):
        return any(a - 1e-6 <= t < b for a, b in mutes)

    ev = [e for e in ev if e['kind'] in ('revcrash', 'riser', 'crash') or not muted(e['t'])]
    # 808 vor einem Break kuerzen
    for e in ev:
        if e['kind'] == '808':
            for a, b in mutes:
                if e['t'] < a < e['t'] + e['dur']:
                    e['dur'] = a - e['t']
    ev.sort(key=lambda e: e['t'])
    return ev, mutes


# --------------------------------------------------------------------------- MIDI out

def write_midi(parts, path, drums=None, end_beat=None):
    tpb = 480
    mid = mido.MidiFile(type=1, ticks_per_beat=tpb)
    meta = mido.MidiTrack()
    mid.tracks.append(meta)
    meta.append(mido.MetaMessage('track_name', name='Egoist', time=0))
    meta.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(BPM), time=0))
    meta.append(mido.MetaMessage('time_signature', numerator=4, denominator=4, time=0))
    meta.append(mido.MetaMessage('key_signature', key='Fm', time=0))
    marks = [(round(s['start_beat'] * tpb), s['name']) for s in SECS]
    last = 0
    for tick, name in marks:
        meta.append(mido.MetaMessage('marker', text=name, time=tick - last))
        last = tick
    if end_beat is not None:
        meta.append(mido.MetaMessage('end_of_track', time=round(end_beat * tpb) - last))

    def add_track(name, channel, program, items, ccs=()):
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        tr.append(mido.MetaMessage('track_name', name=name, time=0))
        abs_ev = []
        if program is not None:
            abs_ev.append((0, 0, mido.Message('program_change', channel=channel, program=program)))
        for (t, c, v) in ccs:
            abs_ev.append((round(t * tpb), 1, mido.Message('control_change', channel=channel, control=c, value=v)))
        for (t, d, p, v) in items:
            a = round(t * tpb)
            b = max(a + 1, round((t + d) * tpb))
            abs_ev.append((a, 2, mido.Message('note_on', channel=channel, note=p, velocity=v)))
            abs_ev.append((b, 0, mido.Message('note_off', channel=channel, note=p, velocity=0)))
        abs_ev.sort(key=lambda x: (x[0], x[1]))
        now = 0
        for tick, _, msg in abs_ev:
            tr.append(msg.copy(time=tick - now))
            now = tick
        if end_beat is not None:
            tr.append(mido.MetaMessage('end_of_track', time=max(0, round(end_beat * tpb) - now)))

    for p in parts:
        add_track(p.name, p.channel, p.program, p.notes, sorted(p.cc))
    if drums is not None:
        gm = {'kick': 36, 'snare': 39, 'hat': 42, 'ohat': 46, 'crash': 49}
        dn, bn = [], []
        for e in drums:
            if e['kind'] in gm:
                dn.append((e['t'], 0.2, gm[e['kind']], int(np.clip(110 * e['vel'], 1, 127))))
            elif e['kind'] == '808':
                bn.append((e['t'], e['dur'], e['note'] + 12, int(np.clip(112 * e['vel'], 1, 127))))
        add_track('808', 3, 38, bn)
        add_track('Drums', 9, None, dn)
    mid.save(path)


# --------------------------------------------------------------------------- synthesis helpers

def t_of(n):
    return np.arange(n) / SR


def sos(kind, f, order=2):
    return signal.butter(order, f, btype=kind, fs=SR, output='sos')


def filt(x, kind, f, order=2):
    return signal.sosfilt(sos(kind, f, order), x, axis=0)


def norm_peak(x, p=1.0):
    mx = np.max(np.abs(x))
    return x * (p / mx) if mx > 0 else x


def synth_kick(rng):
    n = int(0.32 * SR)
    t = t_of(n)
    f = 46 + 120 * np.exp(-t / 0.03)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.14)
    click = filt(rng.standard_normal(n), 'band', [1500, 9000]) * np.exp(-t / 0.004) * 0.5
    x = np.tanh(1.8 * (body + click)) / np.tanh(1.8)
    x *= np.clip((0.32 - t) / 0.02, 0, 1)
    return norm_peak(x)


def synth_snare(rng):
    n = int(0.5 * SR)
    t = t_of(n)
    nz = filt(rng.standard_normal(n), 'band', [900, 7000])
    clap = np.zeros(n)
    for i, d in enumerate([0.0, 0.010, 0.019, 0.029]):
        s = int(d * SR)
        clap[s:] += nz[s:] * np.exp(-(t[s:] - d) / (0.007 if i < 3 else 0.15))
    f = 175 + 60 * np.exp(-t / 0.01)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.055)
    wires = filt(rng.standard_normal(n), 'band', [2500, 11000]) * np.exp(-t / 0.11)
    x = norm_peak(clap) * 0.9 + body * 0.6 + norm_peak(wires) * 0.22
    return norm_peak(x)


_HAT_F = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0]) * 1.6


def synth_hat(rng, open_=False, pitch=1.0):
    dur = 0.6 if open_ else 0.09
    n = int(dur * SR)
    t = t_of(n)
    metal = sum(signal.square(2 * np.pi * f * pitch * t + rng.uniform(0, 6.28)) for f in _HAT_F) / 6
    x = 0.55 * metal + 0.45 * rng.standard_normal(n)
    x = filt(x, 'high', 7200 * min(pitch, 1.3), 4)
    x = filt(x, 'low', 11500, 2)
    x *= np.exp(-t / (0.2 if open_ else 0.021)) * np.clip(t / 0.0006, 0, 1)
    return norm_peak(x)


def synth_crash(rng, dur=2.6):
    n = int(dur * SR)
    t = t_of(n)
    out = np.zeros((n, 2))
    for ch in range(2):
        metal = sum(signal.square(2 * np.pi * f * r * t + rng.uniform(0, 6.28))
                    for f in _HAT_F for r in (1.0, 1.37)) / 12
        x = 0.35 * metal + 0.65 * rng.standard_normal(n)
        x = filt(x, 'high', 3800, 4)
        x = filt(x, 'low', 13000, 2)
        out[:, ch] = x * np.exp(-t / 0.75) * np.clip(t / 0.002, 0, 1)
    return norm_peak(out)


def synth_808(f0, dur, glide_to=None):
    n = int((dur + 0.025) * SR)
    t = t_of(n)
    f = np.full(n, f0)
    if glide_to:
        gs = 0.55 * dur
        k = np.clip((t - gs) / max(1e-3, dur - gs), 0, 1)
        f = f0 * (glide_to / f0) ** (k ** 1.4)
    f = f * (1 + 0.85 * np.exp(-t / 0.011))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR)
    amp = np.exp(-t / 1.25) * np.clip(t / 0.002, 0, 1) * np.clip((dur + 0.025 - t) / 0.025, 0, 1)
    x *= amp
    x = 0.65 * np.tanh(2.6 * x) / np.tanh(2.6) + 0.35 * x
    return x


def stft_mask(x, maskfn, nper=2048, hop=512):
    """Zeitvariable Filterung ueber STFT. x: (n, ch). maskfn(freqs, times) -> (F, T)."""
    f, tt, Z = signal.stft(x.T, fs=SR, nperseg=nper, noverlap=nper - hop)
    Z = Z * maskfn(f, tt)[None]
    _, y = signal.istft(Z, fs=SR, nperseg=nper, noverlap=nper - hop)
    y = y.T[:len(x)]
    if len(y) < len(x):
        y = np.vstack([y, np.zeros((len(x) - len(y), y.shape[1]))])
    return y


def lowpass_sweep(x, t_points, f_points, order=2):
    def mask(f, tt):
        fc = np.exp(np.interp(tt, t_points, np.log(f_points)))
        return 1 / np.sqrt(1 + (f[:, None] / fc[None, :]) ** (2 * order))
    return stft_mask(x, mask)


def synth_riser(rng, dur):
    n = int(dur * SR)
    x = rng.standard_normal((n, 2))

    def mask(f, tt):
        k = np.clip(tt / dur, 0, 1)
        fc = 350 * (9500 / 350) ** k
        bw = 0.9
        return np.exp(-0.5 * (np.log2(np.maximum(f[:, None], 1) / fc[None, :]) / bw) ** 2)
    y = stft_mask(x, mask)
    ramp = np.clip(t_of(n) / dur, 0, 1) ** 2.2
    return norm_peak(y * ramp[:, None])


def make_ir(rng, rt60, length, predelay=0.02, hi_ratio=0.45, width=1.0):
    n = int(length * SR)
    t = t_of(n)
    ir = np.zeros((n, 2))
    for ch in range(2):
        nz = rng.standard_normal(n)
        lo = filt(nz, 'low', 2200)
        hi = nz - lo
        ir[:, ch] = lo * np.exp(-6.91 * t / rt60) + 0.5 * hi * np.exp(-6.91 * t / (rt60 * hi_ratio))
    ir *= np.clip(t / 0.012, 0, 1)[:, None]
    mid = ir.mean(axis=1, keepdims=True)
    ir = mid + width * (ir - mid)
    pd = int(predelay * SR)
    ir = np.vstack([np.zeros((pd, 2)), ir])
    return ir / np.sqrt(np.sum(ir ** 2) / 2)


def reverb(x, ir, wet, hp=200, lp=9000):
    src = filt(filt(x, 'high', hp), 'low', lp)
    y = np.zeros_like(x)
    for ch in range(2):
        y[:, ch] = signal.oaconvolve(src[:, ch], ir[:, ch])[:len(x)]
    return x + wet * y


def tape_wobble(x, rng, depth_ms=1.1, rate=0.42):
    n = len(x)
    t = t_of(n)
    slow = filt(rng.standard_normal(n), 'low', 1.5, 1)
    slow = slow / (np.max(np.abs(slow)) + 1e-9)
    d = depth_ms / 1000 * (1 + 0.65 * np.sin(2 * np.pi * rate * t) + 0.35 * slow) * SR
    idx = np.arange(n) - d
    return np.stack([np.interp(idx, np.arange(n), x[:, ch]) for ch in range(2)], axis=1)


def place(buf, x, t_sec, gain=1.0, pan=0.0):
    i = int(round(t_sec * SR))
    if i >= len(buf) or i < 0:
        return
    x = x[:len(buf) - i]
    if x.ndim == 1:
        a = (pan + 1) * np.pi / 4
        buf[i:i + len(x), 0] += gain * np.cos(a) * np.sqrt(2) * x
        buf[i:i + len(x), 1] += gain * np.sin(a) * np.sqrt(2) * x
    else:
        buf[i:i + len(x)] += gain * x


def section_curve(n, levels):
    """Stufenweise Lautstaerke je Abschnitt (weich ueberblendet)."""
    g = np.zeros(n)
    for sec in SECS:
        a, b = int(sec['start_beat'] * BEAT * SR), int(sec['end_beat'] * BEAT * SR)
        g[a:b] = levels.get(sec['mode'], 0.0)
    g[int(END_BEAT * BEAT * SR):] = levels.get('end', 0.0)
    return uniform_filter1d(g, int(0.3 * SR))


# --------------------------------------------------------------------------- render

def fluid_render(midpath, wavpath, gain):
    subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', str(gain), '-r', str(SR),
                    '-O', 'float', '-T', 'wav', '-F', str(wavpath), SF2, str(midpath)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    import warnings
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        sr, x = wavfile.read(wavpath)
    assert sr == SR, sr
    x = x.astype(np.float64)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    return x


def fit(x, n):
    if len(x) >= n:
        return x[:n]
    return np.vstack([x, np.zeros((n - len(x), x.shape[1]))])


def render_synth(events, n, rng):
    st = {k: np.zeros((n, 2)) for k in ('kick', 'snare', 'hats', '808', 'fx')}
    kick = synth_kick(rng)
    snares = [synth_snare(rng) for _ in range(3)]
    hats = [synth_hat(rng) for _ in range(6)]
    hit_times = []
    evs808 = [e for e in events if e['kind'] == '808']
    hat_times = [e['t'] for e in events if e['kind'] in ('hat', 'ohat')]
    for e in events:
        ts = e['t'] * BEAT
        k = e['kind']
        if k == 'kick':
            place(st['kick'], kick, ts, e['vel'])
            hit_times.append((ts, e['vel']))
        elif k == 'snare':
            place(st['snare'], snares[rng.integers(3)], ts, e['vel'], pan=rng.uniform(-0.04, 0.04))
        elif k == 'hat':
            x = hats[rng.integers(6)] if e['pitch'] == 1.0 else synth_hat(rng, pitch=e['pitch'])
            place(st['hats'], x, ts, max(0.05, e['vel']), pan=0.18)
        elif k == 'ohat':
            nxt = [h for h in hat_times if h > e['t'] + 1e-6]
            x = synth_hat(rng, open_=True)
            if nxt:
                ln = int((nxt[0] - e['t']) * BEAT * SR)
                x = x[:ln] * np.clip((ln - np.arange(min(ln, len(x)))) / (0.004 * SR), 0, 1)
            place(st['hats'], x, ts, e['vel'] * 0.8, pan=0.18)
        elif k == 'crash':
            place(st['fx'], synth_crash(rng), ts, e['vel'] * 0.55)
        elif k == 'revcrash':
            c = synth_crash(rng, dur=2 * BEAT)[::-1]
            c *= np.clip(np.arange(len(c)) / (0.6 * len(c)), 0, 1)[:, None] ** 1.5
            place(st['fx'], c, ts - len(c) / SR, e['vel'] * 0.6)
        elif k == 'riser':
            place(st['fx'], synth_riser(rng, e['dur'] * BEAT), ts, e['vel'] * 0.32)
    # 808: monophon, jeder neue Ton beendet den alten
    for i, e in enumerate(evs808):
        dur = e['dur'] * BEAT
        if i + 1 < len(evs808):
            dur = min(dur, (evs808[i + 1]['t'] - e['t']) * BEAT)
        x = synth_808(hz(e['note']), dur, hz(e['glide']) if e['glide'] else None)
        place(st['808'], x, e['t'] * BEAT, e['vel'])
        hit_times.append((e['t'] * BEAT, e['vel']))
    st['808'] = filt(st['808'], 'low', 3500, 2)
    return st, hit_times


def sidechain(n, hits, depth=0.22, tau=0.2):
    imp = np.zeros(n)
    for ts, v in hits:
        i = int(ts * SR)
        if i < n:
            imp[i] = max(imp[i], v)
    a = np.exp(-1 / (tau * SR))
    env = signal.lfilter([1.0], [1.0, -a], imp)
    env = np.clip(env, 0, 1)
    env = uniform_filter1d(env, int(0.006 * SR))
    return 1 - depth * env


def crackle(n, rng):
    x = np.zeros(n)
    cnt = int(n / SR * 11)
    pos = rng.integers(0, n, cnt)
    x[pos] = rng.exponential(0.35, cnt) * rng.choice([-1, 1], cnt)
    x = filt(x, 'band', [700, 7000])
    hiss = filt(rng.standard_normal(n), 'band', [300, 5000]) * 0.012
    rumble = filt(rng.standard_normal(n), 'low', 60) * 0.05
    y = x + hiss + rumble
    return np.stack([y, np.roll(y, 37)], axis=1)


def compress(x, thr_db, ratio, win_ms=8, rel_ms=90):
    """Sanfter Kompressor (Peak-Detektor, schnelle Attack, weiches Release)."""
    lvl = np.max(np.abs(x), axis=1)
    w = max(1, int(win_ms / 1000 * SR))
    env = uniform_filter1d(maximum_filter1d(lvl, w), w)
    red = np.maximum(0, 20 * np.log10(env + 1e-9) - thr_db) * (1 - 1 / ratio)
    g = 10 ** (-red / 20)
    a = np.exp(-1 / (rel_ms / 1000 * SR))
    rel = signal.lfilter([1 - a], [1, -a], g, zi=[g[0] * a])[0]
    return x * np.minimum(g, rel)[:, None]


def rms_db(x, a, b):
    seg = x[int(a * SR):int(b * SR)]
    return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-12)


def true_peak_env(x, over=4, chunk=1 << 18, pad=64):
    """Peak pro Sample inkl. Inter-Sample-Spitzen (4x Oversampling, blockweise)."""
    n = len(x)
    pk = np.empty(n)
    for s in range(0, n, chunk):
        a, b = max(0, s - pad), min(n, s + chunk + pad)
        up = signal.resample_poly(x[a:b].astype(np.float32), over, 1, axis=0)
        mx = np.max(np.abs(up), axis=1).reshape(-1, over).max(axis=1)
        e = min(n, s + chunk)
        pk[s:e] = mx[s - a:s - a + (e - s)]
    return np.maximum(pk, np.max(np.abs(x), axis=1))


def limiter(x, ceiling_db=CEILING_DB, look_ms=2.5, release_ms=120):
    c = 10 ** (ceiling_db / 20)
    peak = true_peak_env(x)
    req = np.minimum(1.0, c / np.maximum(peak, 1e-9))
    w = int(look_ms / 1000 * SR) | 1
    g = minimum_filter1d(req, size=2 * w + 1)
    g = uniform_filter1d(g, size=2 * w + 1)
    a = np.exp(-1 / (release_ms / 1000 * SR))
    rel = signal.lfilter([1 - a], [1, -a], g, zi=[g[0] * a])[0]
    g = np.minimum(g, rel)
    limiter.last_gr_db = -20 * np.log10(np.maximum(g, 1e-9))
    return x * g[:, None]


def measure(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af', 'ebur128=peak=true',
                        '-f', 'null', '-'], capture_output=True, text=True)
    txt = r.stderr[r.stderr.rfind('Summary:'):]
    lufs = float(re.search(r'I:\s+(-?[\d.]+) LUFS', txt).group(1))
    lra = float(re.search(r'LRA:\s+(-?[\d.]+) LU', txt).group(1))
    tp = float(re.search(r'Peak:\s+(-?[\d.]+|-inf) dBFS', txt).group(1))
    return lufs, lra, tp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--stems', action='store_true')
    ap.add_argument('--out', default=str(HERE / 'exports'))
    ap.add_argument('--master-only', action='store_true', help='nur Mastering aus out/premaster.npy wiederholen')
    args = ap.parse_args()
    outdir = Path(args.out)
    outdir.mkdir(parents=True, exist_ok=True)
    work = HERE / 'out'
    work.mkdir(exist_ok=True)

    if args.master_only:
        mix = np.load(work / 'premaster.npy').astype(np.float64)
        return master_and_export(mix, outdir, work, np.random.default_rng(SEED + 1))

    rng = np.random.default_rng(SEED)
    piano, strings, choir = gen_parts(rng)
    drums, mutes = gen_drums(rng)
    n = int(TOTAL_SEC * SR)
    end_midi = END_BEAT + FINAL_BEATS + 3

    # MIDI fuer die DAW
    write_midi([piano], outdir / 'Egoist_Piano.mid', end_beat=end_midi)
    write_midi([piano, strings, choir], outdir / 'Egoist_Arrangement.mid', drums=drums, end_beat=end_midi)

    # Instrumente rendern
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        rendered = {}
        for part, gain in ((piano, 0.7), (strings, 0.6), (choir, 0.6)):
            mp = td / f'{part.name}.mid'
            write_midi([part], mp, end_beat=end_midi)
            rendered[part.name] = fit(fluid_render(mp, td / f'{part.name}.wav', gain), n)

    synth, hits = render_synth(drums, n, rng)
    stems = {
        'piano': rendered['Piano'], 'strings': rendered['Strings'], 'choir': rendered['Choir'],
        '808': synth['808'], 'kick': synth['kick'], 'snare': synth['snare'], 'hats': synth['hats'],
        'fx': synth['fx'],
    }

    # --- Klangbearbeitung
    intro_end = SECS[0]['end_beat'] * BEAT
    out_start = SECS[-1]['start_beat'] * BEAT
    p = stems['piano']
    p = tape_wobble(p, rng)
    # Intro: Filter oeffnet sich in die Hook; Outro: schliesst sich wieder
    seg = int((intro_end + 0.6) * SR)
    p[:seg] = lowpass_sweep(p[:seg], [0, intro_end - 3.2, intro_end - 0.8, intro_end, intro_end + 0.6],
                            [650, 1100, 1800, 19000, 19000])
    o = int((out_start - 0.5) * SR)
    tail_t = len(p) / SR - out_start + 0.5
    p[o:] = lowpass_sweep(p[o:], [0, 0.5 + 2 * BAR, tail_t], [19000, 5000, 700])
    # Bass-Bereich in Abschnitten mit 808 freiraeumen
    p_hp = filt(p, 'high', 110, 2)
    k808 = section_curve(n, {'hook': 1, 'hook3': 1, 'verse1': 1, 'verse2': 1})
    p = p * (1 - k808[:, None]) + p_hp * k808[:, None]
    p = filt(p, 'high', 35, 2)
    stems['piano'] = p
    stems['strings'] = filt(filt(tape_wobble(stems['strings'], rng, 0.8), 'high', 160), 'low', 7000)
    stems['choir'] = filt(filt(stems['choir'], 'high', 220), 'low', 8000)

    # --- Pegel kalibrieren (gemessen in Hook 1 bzw. Hook 3)
    h1 = (SECS[1]['start_beat'] * BEAT, SECS[1]['end_beat'] * BEAT)
    h3 = (SECS[6]['start_beat'] * BEAT, SECS[6]['end_beat'] * BEAT)
    targets = {'piano': (-18.5, h1), 'strings': (-27.0, h1), 'choir': (-33.5, h3), '808': (-15.5, h1),
               'kick': (-24.0, h1), 'snare': (-22.5, h1), 'hats': (-33.5, h1)}
    for k, (tgt, (a, b)) in targets.items():
        stems[k] = stems[k] * 10 ** ((tgt - rms_db(stems[k], a, b)) / 20)
    stems['fx'] = norm_peak(stems['fx'], 10 ** (-9 / 20))
    stems['piano'] = compress(stems['piano'], rms_db(stems['piano'], *h1) + 7, 2.5)

    # --- Effekte & Sidechain
    hall = make_ir(rng, rt60=2.6, length=3.4, predelay=0.025)
    room = make_ir(rng, rt60=0.9, length=1.2, predelay=0.008, width=0.8)
    stems['piano'] = reverb(stems['piano'], hall, 0.34)
    stems['strings'] = reverb(stems['strings'], hall, 0.5)
    stems['choir'] = reverb(stems['choir'], hall, 0.6)
    stems['snare'] = reverb(stems['snare'], room, 0.22, hp=400)
    stems['hats'] = reverb(stems['hats'], room, 0.07, hp=3000)
    stems['fx'] = reverb(stems['fx'], hall, 0.25, hp=500, lp=12000)
    duck = sidechain(n, hits)[:, None]
    for k in ('piano', 'strings', 'choir'):
        stems[k] = stems[k] * duck
    vin = crackle(n, rng)
    vin *= 10 ** (-44 / 20) / np.sqrt(np.mean(vin ** 2))
    stems['vinyl'] = vin * section_curve(
        n, {'intro': 1.0, 'outro': 1.0, 'bridge': 0.8, 'end': 1.0, 'hook': 0.3, 'hook3': 0.3,
            'verse1': 0.4, 'verse2': 0.4})[:, None]
    stems['drums'] = stems.pop('kick') + stems.pop('snare') + stems.pop('hats')
    stems['drums'] = np.tanh(stems['drums'] * 1.4) / 1.4

    mix = sum(stems.values())
    mix = filt(mix, 'high', 24, 2)
    # Ende sauber ausblenden
    fade = int(2.5 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    np.save(work / 'premaster.npy', mix.astype(np.float32))
    if args.stems:
        sd = work / 'stems'
        sd.mkdir(exist_ok=True)
        for k, x in stems.items():
            wavfile.write(sd / f'Egoist_{k}.wav', SR, x.astype(np.float32))
    master_and_export(mix, outdir, work, rng)


def master_and_export(mix, outdir, work, rng):
    h1 = (SECS[1]['start_beat'] * BEAT, SECS[1]['end_beat'] * BEAT)
    # --- Master: Gain finden, das nach dem Limiter TARGET_LUFS ergibt
    gain = 10 ** ((TARGET_LUFS + 2 - rms_db(mix, *h1)) / 20)
    tmp = work / 'master_probe.wav'
    for _ in range(5):
        master = limiter(mix * gain)
        wavfile.write(tmp, SR, master.astype(np.float32))
        lufs, lra, tp = measure(tmp)
        if abs(lufs - TARGET_LUFS) < 0.15:
            break
        gain *= 10 ** ((TARGET_LUFS - lufs) / 20)
    tmp.unlink()

    # 16-bit WAV mit TPDF-Dither
    q = master * 32767 + (rng.uniform(-0.5, 0.5, master.shape) + rng.uniform(-0.5, 0.5, master.shape))
    wav = outdir / f'{NAME}.wav'
    wavfile.write(wav, SR, np.clip(np.round(q), -32768, 32767).astype(np.int16))
    lufs, lra, tp = measure(wav)

    mp3 = outdir / f'{NAME}.mp3'
    subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-i', str(wav),
                    '-codec:a', 'libmp3lame', '-b:a', '320k', '-id3v2_version', '3',
                    '-metadata', 'title=Egoist (Instrumental)', '-metadata', 'genre=Hip-Hop',
                    '-metadata', 'TBPM=75', '-metadata', 'TKEY=Fm',
                    '-metadata', 'comment=Emotional Piano Beat - 75 BPM - F-Moll', str(mp3)], check=True)

    gr = limiter.last_gr_db
    print(f'Limiter: Gain-Reduction Median {np.median(gr[gr > 0.01]) if np.any(gr > 0.01) else 0:.2f} dB, '
          f'95% {np.percentile(gr, 95):.2f} dB, max {gr.max():.2f} dB')

    arr = dict(
        title='Egoist', bpm=BPM, half_time_bpm=2 * BPM, key='F-Moll', bar_seconds=BAR,
        duration=round(len(master) / SR, 2),
        loudness=dict(integrated_lufs=lufs, lra=lra, true_peak_dbfs=tp),
        sections=[dict(name=s['name'], mode=s['mode'], bars=s['bars'],
                       start=round(s['start_beat'] * BEAT, 3), end=round(s['end_beat'] * BEAT, 3))
                  for s in SECS],
        chords=[dict(name=c[2], beat=c[0], beats=c[1]) for c in LOOP],
    )
    (HERE / 'arrangement.json').write_text(json.dumps(arr, indent=2, ensure_ascii=False) + '\n')
    print(json.dumps(dict(wav=str(wav), mp3=str(mp3), duration=arr['duration'],
                          lufs=lufs, lra=lra, true_peak=tp), indent=2))


if __name__ == '__main__':
    main()
