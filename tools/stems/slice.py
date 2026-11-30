"""Cut a rendered stem set into AURA's phrases (ADR 0025): one MP3 per phrase in public/stems/<set>/, and the
set in the manifest the engine reads, src/engine/stems/stem-sets.json. See compose.py for the whole pipeline.

Each phrase is cut from its known start: 10 ms before it (a fade in), through its six bars and its last
chord's ring, `CUT_SECONDS` in all, the last `FADE_SECONDS` faded to exact silence on a cos² curve (the engine
cross-fades over its own last 6 s besides). Phrases are matched to one another by RMS, so none jumps out of
the sequence, then the set is scaled so its loudest peak is −1 dBFS; the Preset's level and `output.gainDb`
set how loud it plays.
"""
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SET = 'evening'
RENDER = ROOT / 'renders' / 'stems' / SET
PUBLIC = ROOT / 'public' / 'stems' / SET
MANIFEST = ROOT / 'src' / 'engine' / 'stems' / 'stem-sets.json'

RATE = 48_000
PRE_ROLL = 0.01
CUT_SECONDS = 32
FADE_SECONDS = 3
PEAK = 10 ** (-1 / 20)
BITRATE = '160k'
# The set's budget (ADR 0025).
MAX_BYTES = 5 * 1024 * 1024


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def cut(audio, seconds):
    start = max(0, int((seconds - PRE_ROLL) * RATE))
    phrase = audio[start:start + int(CUT_SECONDS * RATE)].copy()
    rise = int(PRE_ROLL * RATE)
    phrase[:rise] *= np.sin(np.linspace(0, np.pi / 2, rise))[:, None] ** 2
    fade = int(FADE_SECONDS * RATE)
    phrase[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    return phrase


def rms_db(phrase):
    return 10 * np.log10(np.mean(phrase ** 2) + 1e-20)


def encode(phrase, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                    '-codec:a', 'libmp3lame', '-b:a', BITRATE, str(path)],
                   input=phrase.astype(np.float32).tobytes(), check=True)


def main():
    meta = json.loads((RENDER / 'phrases.json').read_text())
    master = read(RENDER / 'render' / 'master.wav')
    phrases = [cut(master, each['seconds']) for each in meta['phrases']]
    levels = [rms_db(each) for each in phrases]
    target = float(np.mean(levels))
    phrases = [each * 10 ** ((target - level) / 20) for each, level in zip(phrases, levels)]
    peak = max(float(np.abs(each).max()) for each in phrases)
    files = []
    for index, phrase in enumerate(phrases):
        name = f'stems/{SET}/{index + 1:02d}.mp3'
        encode(phrase * (PEAK / peak), ROOT / 'public' / name)
        files.append(name)
        print(f'{name}: RMS {levels[index]:+.1f} dB before matching')
    size = sum((ROOT / 'public' / name).stat().st_size for name in files)
    print(f'{len(files)} phrases, {size / 1024 / 1024:.2f} MB (budget {MAX_BYTES / 1024 / 1024:.0f} MB)')
    if size > MAX_BYTES:
        raise SystemExit('over the budget (ADR 0025)')
    manifest = json.loads(MANIFEST.read_text())
    manifest['sets'][SET] = {'rootHz': meta['rootHz'], 'phrases': files}
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
