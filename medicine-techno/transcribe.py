import json, sys
from faster_whisper import WhisperModel
m = WhisperModel(sys.argv[2] if len(sys.argv) > 2 else "small", device="cpu", compute_type="int8", cpu_threads=2)
import librosa
audio, _ = librosa.load(sys.argv[1], sr=16000, mono=True)
segs, info = m.transcribe(audio, language="en", word_timestamps=True, vad_filter=False, beam_size=5,
                          condition_on_previous_text=False)
out = []
for s in segs:
    words = [(w.word, round(w.start, 2), round(w.end, 2)) for w in s.words]
    out.append({"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip(), "words": words})
    print(f"{s.start:7.2f}-{s.end:7.2f}  {s.text.strip()}", flush=True)
json.dump(out, open("analysis/lyrics.json", "w"), indent=1)
