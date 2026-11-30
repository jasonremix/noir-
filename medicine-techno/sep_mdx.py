"""Minimal MDX-Net (UVR) ONNX vocal separation: python3 sep_mdx.py in.wav model.onnx out_vocals.wav out_inst.wav"""
import sys
import numpy as np
import soundfile as sf
import torch
import onnxruntime as ort

inp, model, out_v, out_i = sys.argv[1:5]
N_FFT, HOP, DIM_F, DIM_T, COMP = 7680, 1024, 3072, 256, 1.009
mix, sr = sf.read(inp, always_2d=True, dtype="float32")
mix = mix.T  # (2, n)
n = mix.shape[1]
chunk = HOP * (DIM_T - 1)
trim = N_FFT // 2
gen = chunk - 2 * trim
pad = gen - n % gen
mixp = np.concatenate([np.zeros((2, trim), np.float32), mix, np.zeros((2, pad + trim), np.float32)], axis=1)
win = torch.hann_window(N_FFT, periodic=True)
nb = N_FFT // 2 + 1
sess = ort.InferenceSession(model, providers=["CPUExecutionProvider"])


def stft(x):
    X = torch.stft(x, N_FFT, HOP, window=win, center=True, return_complex=True)  # (2, nb, T)
    X = torch.view_as_real(X).permute(0, 3, 1, 2).reshape(1, 4, nb, DIM_T)
    return X[:, :, :DIM_F]


def istft(X):
    X = torch.cat([X, torch.zeros(1, 4, nb - DIM_F, DIM_T)], dim=2)
    X = X.reshape(2, 2, nb, DIM_T).permute(0, 2, 3, 1).contiguous()
    return torch.istft(torch.view_as_complex(X), N_FFT, HOP, window=win, center=True)


outs = []
for i in range(0, n + pad, gen):
    w = torch.from_numpy(mixp[:, i:i + chunk].copy())
    spec = stft(w).numpy()
    # UVR "denoise": average of f(x) and -f(-x)
    a = sess.run(None, {"input": spec})[0]
    b = sess.run(None, {"input": -spec})[0]
    v = istft(torch.from_numpy((a - b) * 0.5)).numpy()
    outs.append(v[:, trim:-trim])
    print(f"{i / (n + pad) * 100:5.1f}%", flush=True)
voc = np.concatenate(outs, axis=1)[:, :n] * COMP
sf.write(out_v, voc.T, sr, subtype="FLOAT")
sf.write(out_i, (mix - voc).T, sr, subtype="FLOAT")
print("done")
