# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["demucs", "torch", "torchaudio<2.9", "soundfile", "numpy"]
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
# [tool.uv.sources]
# torch = { index = "pytorch-cpu" }
# torchaudio = { index = "pytorch-cpu" }
# ///
"""Demucs htdemucs 4-stem separation of the supplied original (CPU torch).

    uv run audio/tools/separate.py audio/src/original.wav audio/stems
    -> audio/stems/htdemucs/original/{vocals,drums,bass,other}.wav (move them up into audio/stems/)
"""
import subprocess, sys
src, out = sys.argv[1], sys.argv[2]
subprocess.run([sys.executable, "-m", "demucs", "-n", "htdemucs", "-o", out, src], check=True)
