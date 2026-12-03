"""Transcribe the sung hook melodies from the vocal stem into a lead-synth phrase.

Usage: python melody.py <stems_dir>   -> writes melodies.json next to this file

Output notes are in REMIX beats (210 BPM), phrase length 64 beats = 8 original bars.
"""
import json, os, sys
import numpy as np
import librosa
import config as C

SCALE = {4, 6, 7, 9, 11, 0, 2, 3}          # E natural minor + D# (leading tone of the B chord)
SR = 22050
HOP = 128


def snap(m):
    m = int(round(m))
    if m % 12 in SCALE:
        return m
    return m + (1 if (m + 1) % 12 in SCALE else -1)


def transcribe(y, ob0, ob1, min_slots=2):
    obar = 4 * 60 / C.ORIG_BPM
    t0 = C.ORIG_DOWNBEAT + ob0 * obar
    t1 = C.ORIG_DOWNBEAT + ob1 * obar
    seg = y[int(t0 * SR):int(t1 * SR)]
    f0, vf, vp = librosa.pyin(seg, fmin=150, fmax=900, sr=SR, hop_length=HOP, frame_length=2048)
    midi = librosa.hz_to_midi(f0)
    t = librosa.frames_to_time(np.arange(len(f0)), sr=SR, hop_length=HOP)
    slot = obar / 16                                  # 1/16 original note = 1/2 remix beat
    nslots = int(round((t1 - t0) / slot))
    seq = []
    for i in range(nslots):
        m = (t >= i * slot) & (t < (i + 1) * slot)
        v = vf[m]
        if m.sum() == 0 or v.mean() < 0.55:
            seq.append(None)
            continue
        seq.append(snap(np.nanmedian(midi[m][v])))
    # merge runs, bridge one-slot gaps (legato anthem lead)
    for i in range(1, len(seq) - 1):
        if seq[i] is None and seq[i - 1] is not None and seq[i - 1] == seq[i + 1]:
            seq[i] = seq[i - 1]
    notes = []
    i = 0
    while i < len(seq):
        if seq[i] is None:
            i += 1
            continue
        j = i
        while j + 1 < len(seq) and seq[j + 1] == seq[i]:
            j += 1
        L = j - i + 1
        if L >= min_slots:
            notes.append([i * 0.5, L * 0.5, seq[i]])
        i = j + 1
    # extend each note up to the next one when the gap is short (<= 1 remix beat)
    for k in range(len(notes) - 1):
        gap = notes[k + 1][0] - (notes[k][0] + notes[k][1])
        if 0 < gap <= 1.0:
            notes[k][1] += gap
    return notes


if __name__ == '__main__':
    y, _ = librosa.load(os.path.join(sys.argv[1], 'vocals.wav'), sr=SR, mono=True)
    out = {'A': transcribe(y, 24, 32), 'B': transcribe(y, 48, 56)}
    names = librosa.midi_to_note
    for k, v in out.items():
        print(k, len(v), 'notes:', ' '.join(f"{n[0]:g}:{names(n[2])}({n[1]:g})" for n in v))
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'melodies.json'), 'w'))
