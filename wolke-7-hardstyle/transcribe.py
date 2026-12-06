"""Word timestamps of the separated vocal (faster-whisper medium, German) -> work/words.json"""
import json
import numpy as np, soundfile as sf, soxr
from faster_whisper import WhisperModel

x, sr = sf.read("work/stem_vocals.wav")
audio = soxr.resample(x.mean(1), sr, 16000).astype(np.float32)

m = WhisperModel("medium", device="cpu", compute_type="int8", cpu_threads=4)
segs, info = m.transcribe(audio, language="de", word_timestamps=True, vad_filter=False,
                          beam_size=5, condition_on_previous_text=False,
                          initial_prompt="Auf Wolke sieben, nur wir zwei. Du hebst mich hoch, ich seh die Welt von oben.")
out = []
for s in segs:
    print(f"{s.start:7.2f}-{s.end:7.2f} {s.text}")
    out.append(dict(start=s.start, end=s.end, text=s.text, words=[dict(w=w.word, s=w.start, e=w.end, p=w.probability) for w in s.words]))
json.dump(out, open("work/words.json", "w"), ensure_ascii=False, indent=1)
