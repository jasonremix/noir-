# Arrangement of the remix. Executed inside build.py (shares its namespace).
# Remix bars at 210 BPM; one original bar = two remix bars.  ob = original bar number.

# ---------------------------------------------------------------- vocal helpers
_ve = env_follow(np.abs(VOC).max(axis=1), 0.005, 0.04)


def cut_point(ob):
    if ob in C.VOCAL_CUTS:
        return obar_to_sample(ob) + int(round(C.VOCAL_CUTS[ob] / F * SR))
    return auto_cut(ob)


def auto_cut(ob):
    """Quietest moment of the vocal just before original bar `ob` (keeps pickups attached
    to the phrase they belong to)."""
    c = obar_to_sample(ob)
    a = c - int(2.2 * BEAT * 2 * SR)            # up to ~2 original beats before the bar
    b = c + int(0.15 * BEAT * 2 * SR)
    w = _ve[max(a, 0):b]
    k = int(0.06 * SR)
    sm = np.convolve(w, np.ones(k) / k, mode='same')
    # prefer the latest near-silent spot, else the global minimum of the window
    thr = sm.min() + 0.15 * (np.percentile(sm, 60) - sm.min())
    quiet = np.where(sm <= thr)[0]
    j = quiet[-1] if len(quiet) else int(sm.argmin())
    return max(a, 0) + j


def vocal(b, ob0, ob1, gain=1.0, fade_out=0.03, end_trim=0.0):
    """Place original bars [ob0, ob1) of the half-time vocal at remix bar b (pickup before b).
    end_trim (original seconds) ends the phrase early so the next phrase's pickup is not sung over."""
    s, e = cut_point(ob0), cut_point(ob1) - int(end_trim / F * SR)
    x = fade(VOC[s:e].copy(), 0.008, fade_out, 'cos')
    off = obar_to_sample(ob0) - s                 # pickup length in samples
    print(f'  vocal bar {b:5.1f}  orig {ob0}-{ob1}  pickup {off / SR:+.2f}s  len {len(x) / SR:.1f}s')
    i = at(b) - off
    k = min(len(x), N - i)
    bus['vox'][i:i + k] += x[:k] * gain


def music(b, ob0, ob1, gain=1.0, stem=None, name='music', fin=0.0, fout=0.05):
    stem = OTH if stem is None else stem
    a, e = obar_to_sample(ob0), obar_to_sample(ob1)
    x = fade(stem[a:e].copy(), fin, fout, 'cos')
    put(name, x, b, gain)


def melody(key, b0, b1, voice='supersaw', gain=0.35, octave=0, cutoff=7500):
    ph = [(n[0], n[1], n[2]) for n in C.MELODY[key]]
    if ph:
        lead(b0, b1, ph, voice=voice, gain=gain, octave=octave, cutoff=cutoff)


def filtered(name, b0, b1, f0, f1):
    a, e = at(b0), at(b1)
    bus[name][a:e] = sweep_lp(bus[name][a:e], f0, f1, 2)


def highpassed(name, b0, b1, f0, f1):
    a, e = at(b0), at(b1)
    bus[name][a:e] = sweep_hp(bus[name][a:e], f0, f1, 2)


# ================================================================= INTRO 0-16
music(0, 0, 8, 1.0, fin=0.5)                       # the original 2008 intro synths, half-time
music(0, 0, 4, 0.8, stem=BAS, name='bass', fout=0.4)
pads(0, 16, 0, gain=0.22)
filtered('music', 0, 8, 900, 12000)
kicks(8, 16, 'raw', 0.8, lp_from=250, lp_to=6000, skip_last_beats=2)
groove(8, 16, clap_g=0.0, hat_g=0.12)
build_up(12, 16, roll=True, rise=True, g=0.7)
put('kick', K['horns'], 8, 0.6)
kick_times.append(bar(8))

# ================================================================= VERSE 1 16-48
vocal(16, 8, 24)
music(16, 8, 24, 0.9)
kicks(16, 48, 'raw', 0.6, skip_last_beats=2)
groove(16, 48, clap_g=0.45, hat_g=0.16)
pads(32, 48, 16, gain=0.12, cutoff=2200)
put('fx', CRASH, 16, 0.35)
put('sub', IMPACT, 16, 0.4)
put('fx', downlifter(4.0), 46, 0.25)

# ================================================================= BREAKDOWN 1 48-64  chorus A (title line)
vocal(48, 24, 32, fade_out=0.25, end_trim=0.40)
music(48, 24, 32, 1.0)
music(48, 24, 31, 0.9, stem=BAS, name='bass')
pads(48, 64, 24, gain=0.3)
melody('A', 56, 64, 'supersaw', 0.22, octave=1, cutoff=5000)
filtered('lead', 56, 64, 600, 9000)
build_up(56, 64, roll=True, rise=True, g=1.0)
drop_hit(48)

# ================================================================= DROP 1 64-96
drop_hit(64)
kicks(64, 92, 'main', 1.0)
groove(64, 92, clap_g=0.55, hat_g=0.2)
vocal(64, 24, 32, fade_out=0.25, end_trim=0.40)
melody('A', 64, 80, 'supersaw', 0.18, octave=1)
pads(64, 92, 24, gain=0.16)
music(64, 24, 32, 0.45)
melody('A', 80, 92, 'hoover', 0.32, cutoff=5200)
melody('A', 80, 92, 'supersaw', 0.22, octave=1)
drop_hit(80)
vocal(80, 24, 26, 0.95)                            # chop: title line
vocal(88, 24, 26, 0.95)
# 92-96: the uptempo drop loop answers the last chorus line
put('kick', fit(K['droploop'], at(96) - at(92)), 92, 0.85)
kick_times.extend([bar(92) + j * BEAT for j in range(16)])
vocal(92, 30, 32, 1.0)

# ================================================================= VERSE 2 96-128
vocal(96, 32, 48)
music(96, 32, 48, 0.85)
kicks(96, 112, 'feedback', 0.5)
kicks(112, 128, 'main', 0.5, skip_last_beats=4)
groove(96, 128, clap_g=0.45, hat_g=0.16)
pads(112, 128, 40, gain=0.12, cutoff=2400)
put('fx', CRASH, 96, 0.35)
put('fx', CRASH, 112, 0.3)
put('fx', downlifter(4.0), 126, 0.25)

# ================================================================= BREAKDOWN 2 128-160  chorus B hook
vocal(128, 48, 64)
music(128, 48, 64, 0.9)
music(128, 48, 60, 0.85, stem=BAS, name='bass', fout=0.3)
pads(128, 160, 48, gain=0.3)
melody('B', 144, 160, 'supersaw', 0.26)          # 2010 euphoric anthem lead
melody('B', 144, 160, 'supersaw', 0.1, octave=1)
filtered('lead', 144, 152, 500, 9000)
reverse_bass(152, 160, 60, gain=0.35)            # 2010 hardstyle tension before the drop
kicks(152, 160, 'raw', 0.55, lp_from=250, lp_to=4000, skip_last_beats=4)  # filtered pre-drop kicks
build_up(144, 160, roll=True, rise=True, g=1.1)
drop_hit(128)

# ================================================================= FINAL DROP 160-192
drop_hit(160)
kicks(160, 184, 'main', 1.0)
kicks(184, 192, 'peep', 0.8, skip_last_beats=2)
for b in (160, 168, 176):
    put('kick', K['horns'], b, 0.5)
groove(160, 192, clap_g=0.55, hat_g=0.2, ohat_g=0.05)
vocal(160, 112, 128, fade_out=0.12)
melody('B', 160, 192, 'hoover', 0.3, octave=-1, cutoff=5200)
melody('B', 160, 192, 'supersaw', 0.2)
pads(160, 192, 112, gain=0.16)
music(160, 112, 128, 0.4)
drop_hit(176)

# ================================================================= 2010 THROWBACK 192-208  reverse bass
vocal(192, 64, 72)
music(192, 64, 72, 0.5)
kicks(192, 208, 'short', 0.9, skip_last_beats=2)
reverse_bass(192, 208, 64, gain=0.5)
pads(192, 208, 64, gain=0.2)
melody('A', 200, 208, 'supersaw', 0.2, octave=1, cutoff=6000)
groove(192, 208, clap_g=0.45, hat_g=0.14)
drop_hit(192)
put('kick', K['horns'], 192, 0.55)

# ================================================================= OUTRO 208-224  chorus A
vocal(208, 72, 80, fade_out=0.12)
music(208, 72, 80, 0.9)
kicks(208, 220, 'main', 0.95)
groove(208, 220, clap_g=0.45, hat_g=0.16)
pads(208, 224, 72, gain=0.25)
melody('A', 208, 220, 'supersaw', 0.18, octave=1)
filtered('kick', 214, 220, 18000, 300)
filtered('perc', 214, 220, 18000, 500)
drop_hit(208)
put('sub', IMPACT, 220, 0.5)
