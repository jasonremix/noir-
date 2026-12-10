"""Stem separation with Demucs (htdemucs_ft): in/song.wav -> work/stem_{drums,bass,other,vocals}.wav"""
import torch, soundfile as sf
from demucs.pretrained import get_model
from demucs.apply import apply_model

torch.set_num_threads(4)
model = get_model("htdemucs_ft")
model.eval()
wav, sr = sf.read("in/song.wav", dtype="float32")
x = torch.from_numpy(wav.T.copy())
ref = x.mean(0)
m, s = ref.mean(), ref.std()
with torch.no_grad():
    out = apply_model(model, ((x - m) / s)[None], device="cpu", shifts=1, split=True, overlap=0.25, progress=True)[0]
out = out * s + m
for name, src in zip(model.sources, out):
    sf.write(f"work/stem_{name}.wav", src.numpy().T, sr, subtype="FLOAT")
