"""Word times of the sung hook parts (pre-chorus, chorus, post-chorus; original 49.5-133 s) with faster-whisper
large-v3 on the separated vocal -> work/words_hook.json (stays local: lyrics). Used for the TikTok lyric edit."""
import json
import numpy as np, soundfile as sf, soxr
from faster_whisper import WhisperModel
import os
# a lyric prompt helps Whisper with the hook; it stays local (work/), the repo is public
PROMPT = open("work/prompt.txt").read().strip() if os.path.exists("work/prompt.txt") else "Alle Risse heilen."

x, sr = sf.read("work/stem_vocals.wav")
a, b = 49.5, 133.5
audio = soxr.resample(x[int(a * sr):int(b * sr)].mean(1), sr, 16000).astype(np.float32)
m = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=4)
segs, info = m.transcribe(audio, language="de", word_timestamps=True, vad_filter=False, beam_size=5,
                          condition_on_previous_text=False,
                          initial_prompt=PROMPT)
out = []
for s in segs:
    print(f"{s.start + a:7.2f}-{s.end + a:7.2f} {s.text}", flush=True)
    out.append(dict(start=s.start + a, end=s.end + a, text=s.text,
                    words=[dict(w=w.word, s=w.start + a, e=w.end + a, p=w.probability) for w in s.words]))
json.dump(out, open("work/words_hook.json", "w"), ensure_ascii=False, indent=1)
