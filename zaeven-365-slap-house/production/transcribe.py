"""Transcribe the isolated vocal (faster-whisper) with word timestamps -> docs/lyrics_raw.json"""
import json, sys
from faster_whisper import WhisperModel
path = sys.argv[1]; out = sys.argv[2]
model = WhisperModel(sys.argv[3] if len(sys.argv) > 3 else 'large-v3-turbo', device='cpu', compute_type='int8')
segs, info = model.transcribe(path, word_timestamps=True, vad_filter=True, beam_size=5,
                              condition_on_previous_text=False)
print('language', info.language, info.language_probability)
res = []
for s in segs:
    words = [{'w': w.word, 't0': round(w.start, 3), 't1': round(w.end, 3), 'p': round(w.probability, 3)} for w in s.words]
    res.append({'t0': round(s.start, 3), 't1': round(s.end, 3), 'text': s.text, 'words': words})
    print(f'{s.start:7.2f} {s.end:7.2f} {s.text}')
json.dump({'language': info.language, 'segments': res}, open(out, 'w'), ensure_ascii=False, indent=1)
