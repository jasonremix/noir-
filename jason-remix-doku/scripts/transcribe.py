# Transkribiert Aufnahmen mit faster-whisper (Wortzeiten, Wahrscheinlichkeiten) nach <ausgabeordner>/<name>.<modell>.json
# Aufruf: python3 scripts/transcribe.py large-v3 transkripte/whisper_roh audio/original/*.m4a
import sys, json, subprocess
import numpy as np
def load(f):
    raw=subprocess.run(["ffmpeg","-nostdin","-i",f,"-f","s16le","-ac","1","-ar","16000","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw,np.int16).astype(np.float32)/32768.0
from faster_whisper import WhisperModel
model_name, outdir = sys.argv[1], sys.argv[2]
files = sys.argv[3:]
m = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=4)
for f in files:
    segs, info = m.transcribe(load(f), language="de", beam_size=5, word_timestamps=True,
                              vad_filter=False, condition_on_previous_text=False, temperature=0.0)
    out = {"file": f, "duration": info.duration, "segments": []}
    for s in segs:
        out["segments"].append({"start": s.start, "end": s.end, "text": s.text,
            "avg_logprob": s.avg_logprob, "no_speech_prob": s.no_speech_prob,
            "words": [{"start": w.start, "end": w.end, "word": w.word, "p": w.probability} for w in (s.words or [])]})
    name = f.split("/")[-1].rsplit(".",1)[0]
    json.dump(out, open(f"{outdir}/{name}.{model_name.replace('/','_')}.json","w"), ensure_ascii=False, indent=1)
    print("done", name, flush=True)
