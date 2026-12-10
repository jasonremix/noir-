# Hört unsichere Stellen isoliert mit mehreren Whisper-Modellen neu (beam und sampling).
# Aufruf (aus jason-remix-doku/): python3 scripts/snippets.py large-v3 medium large-v2
import sys, subprocess
import numpy as np
from faster_whisper import WhisperModel
def load(f,a,b):
    raw=subprocess.run(["ffmpeg","-nostdin","-ss",str(a),"-t",str(b-a),"-i",f,"-f","s16le","-ac","1","-ar","16000","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw,np.int16).astype(np.float32)/32768.0
snips=[("audio/original/C_Veroeffentlichung.m4a",14.4,19.9),("audio/original/C_Veroeffentlichung.m4a",26.4,34.7),
       ("audio/original/C_Veroeffentlichung.m4a",86.5,94.2),("audio/original/B_Neue_Aufnahme.m4a",28.8,40.6),
       ("audio/original/B_Neue_Aufnahme.m4a",84.8,93.8),("audio/original/A_Anfaenge_2.m4a",15.5,29.5),
       ("audio/original/C_Veroeffentlichung.m4a",62.0,70.8)]
for name in sys.argv[1:]:
    m=WhisperModel(name,device="cpu",compute_type="int8",cpu_threads=4)
    for f,a,b in snips:
        x=load(f,a,b)
        res=[]
        for kw in [dict(beam_size=5,temperature=0.0),dict(beam_size=1,best_of=5,temperature=0.6)]:
            segs,_=m.transcribe(x,language="de",condition_on_previous_text=False,vad_filter=False,**kw)
            res.append(" ".join(s.text.strip() for s in segs))
        print(f"[{name}] {f.split('/')[-1]} {a}-{b}\n   greedy/beam: {res[0]}\n   sampled:     {res[1]}",flush=True)
