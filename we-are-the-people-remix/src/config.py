"""Measured facts about the original and the remix settings."""
import json, os

# --- measured on the original (see docs/ANALYSE.md)
ORIG_BPM = 122.98
ORIG_DOWNBEAT = 0.126          # s, bar 0 of the original
KEY = 'E minor'

# rubberband output runs this much early (measured by onset cross-correlation)
STRETCH_EARLY_S = 0.0116

# --- remix
BPM = 210                      # uptempo; vocals run in half-time at 105 BPM
N_BARS = 224
TARGET_LUFS = -6.5             # festival-loud (≈ -7 LUFS per ffmpeg ebur128), voice keeps room
CEILING_DB = -1.2              # true-peak safe for MP3

# kick tuning: measured tail pitch of each sample (Hz) and the target (E1)
KICK_ROOT_HZ = 41.20           # E1
KICK_FIFTH_HZ = 61.74          # B1
KICK_F0 = {'hard-uptempo': 49.5, 'zaag': 49.0, 'feedback': 59.2, 'peep': 43.5, 'horns': 52.0}
DROP_LOOP_SEMI = -2            # the 210 BPM drop loop sits on F#, two semitones down puts it on E

# chord voicings (midi)
V = {
    'Em': [52, 55, 59, 64], 'Bm': [54, 59, 62, 66], 'C': [52, 55, 60, 64],
    'D': [54, 57, 62, 66], 'A': [52, 57, 59, 64], 'B': [54, 59, 63, 66],
}
_cA = ['Em', 'Em', 'Bm', 'Bm', 'C', 'C', 'A', 'B']            # chorus A / verse 2 / bridge
_cB = ['C', 'Em', 'D', 'Bm', 'C', 'Em', 'D', 'D']             # chorus B ("I can't do well ...")
_intro = ['Em', 'Em', 'D', 'Bm', 'C', 'C', 'Em', 'Em']
_v1b = ['Em', 'Em', 'Bm', 'Bm', 'C', 'C', 'Em', 'B']
PROG = (_intro + _intro + _v1b + _cA + _cA + _cA + _cB + _cB + _cA + _cA + _cB + _cB
        + _cA + _cA + _cB + _cB + _cB)
CHORDS = [V[c] for c in PROG]  # index = original bar
ROOT_PC = {'Em': 4, 'Bm': 11, 'C': 0, 'D': 2, 'A': 9, 'B': 11}
ROOTS = [ROOT_PC[c] for c in PROG]

# vocal cut points: seconds relative to the original bar line (negative = pickup before the bar),
# read off the vocal-stem envelope + word timestamps (docs/ANALYSE.md)
VOCAL_CUTS = {8: -0.10, 24: -0.42, 26: 0.45, 30: -0.16, 32: 0.25, 48: -0.14, 64: 0.30,
              72: -0.40, 80: -0.15, 112: -1.50, 128: -0.30}

PHRASE_BEATS = 64              # 8 original bars = 16 remix bars
_mel = os.path.join(os.path.dirname(__file__), 'melodies.json')
MELODY = json.load(open(_mel)) if os.path.exists(_mel) else {'A': [], 'B': []}

BUS_GAIN = {'kick': -9.0, 'perc': -12.0, 'music': -5.0, 'pad': -8.0, 'bass': -4.0, 'lead': -6.0,
            'vox': 3.0, 'fx': -9.0, 'sub': -9.0}

# pre-master gain automation (remix bars, dB at start, dB at end): breakdowns sit lower and
# crescendo into the drops, so the drops hit harder at the same integrated loudness
SECTION_DB = [(0, 8, -3, -3), (8, 16, -2, -0.5), (48, 56, -3, -3), (56, 64, -3, -0.5),
              (128, 144, -3.5, -3.5), (144, 160, -3.5, -0.5)]

SECTIONS = [  # remix bars
    ('Intro', 0, 16), ('Verse 1', 16, 48), ('Breakdown 1 – We are the people', 48, 64),
    ('Drop 1', 64, 96), ('Verse 2', 96, 128), ('Breakdown 2 – Hook', 128, 160),
    ('Final Drop', 160, 192), ('2010 Throwback (Reverse Bass)', 192, 208), ('Outro', 208, 224),
]
PREVIEW = {'start_bar': 47.5, 'seconds': 60.0}

# on-screen lyric captions for the preview video live in captions.json (local only, not in git:
# the song's lyrics are not ours to publish). Format: [[remix_bar, orig_bar, [[start, end, text], ...]], ...]
# with start/end in original seconds relative to that original bar line.
_cap = os.path.join(os.path.dirname(__file__), 'captions.json')
CAPTIONS = json.load(open(_cap)) if os.path.exists(_cap) else []
