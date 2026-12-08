# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["demucs==4.0.1", "torch==2.5.1", "torchaudio==2.5.1", "soundfile", "numpy<2"]
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
# [tool.uv.sources]
# torch = { index = "pytorch-cpu" }
# torchaudio = { index = "pytorch-cpu" }
# ///
"""Vocal stem for the aligner (the skill's lyrics.py step 1, without Whisper: the sheet is supplied).

The default Demucs weights host is not reachable from the build container, so this loads the
htdemucs_ft vocal model (04573f0d) from a local repo folder (the same .th files, mirrored on
Hugging Face as dokodesuka/htdemucs_ft) given as REPO:

    uv run zaeven-365-lyric-video/tools/separate.py out/zaeven-365-lyric-video/models/htdemucs_ft
-> zaeven-365-lyric-video/audio/stems/vocals.wav, no_vocals.wav
"""
import shutil
import subprocess
import sys
from pathlib import Path

FILM = Path(__file__).resolve().parents[1]
repo = Path(sys.argv[1]).resolve()
stems = FILM / "audio" / "stems"
stems.mkdir(parents=True, exist_ok=True)
wav = stems / "_in.wav"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(FILM / "audio" / "music.wav"),
                "-ar", "44100", "-ac", "2", str(wav)], check=True)
subprocess.run([sys.executable, "-m", "demucs", "--two-stems=vocals", "--repo", str(repo), "-n", "htdemucs_vox",
                "-j", "4", "-o", str(stems), str(wav)], check=True)
out = stems / "htdemucs_vox" / "_in"
for name in ("vocals", "no_vocals"):
    shutil.move(str(out / f"{name}.wav"), str(stems / f"{name}.wav"))
shutil.rmtree(stems / "htdemucs_vox")
wav.unlink()
print("->", stems / "vocals.wav")
