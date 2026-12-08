"""Encode the rendered Coloured noise bed for phones (ADR 0031).

    npm run encode-bed -- deep-focus.soft-noise [--seconds 900]

Reads `renders/bed-<preset>.wav` (written by `npm run render-bed`), encodes it in the same
30 s-core MP3 chunks as pieces (reusing import-piece.py's `encode`, encoder delay and chunk
margins), writes the audio to `public/beds/<preset>/` (gitignored, uploaded on deploy) and the
metadata to `src/engine/beds/<preset>/` (`bed.json`, `files.json`). Over a 20 MB bed budget is
refused.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import shutil
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
BEDS_AUDIO = ROOT / "public" / "beds"
BEDS_DATA = ROOT / "src" / "engine" / "beds"
BUDGET_BYTES = 20 * 1024 * 1024
# The piece import's encoder, chunk sizes and encoder delay, reused rather than copied.
_import_spec = importlib.util.spec_from_file_location(
    "import_piece", ROOT / "tools" / "manifest-player" / "import-piece.py"
)
import_piece = importlib.util.module_from_spec(_import_spec)
_import_spec.loader.exec_module(import_piece)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Encode a rendered bed for phones.")
    parser.add_argument("preset", help="Preset id, e.g. deep-focus.soft-noise")
    parser.add_argument("--seconds", type=float, default=900.0)
    args = parser.parse_args(argv)

    wav = ROOT / "renders" / f"bed-{args.preset}.wav"
    if not wav.exists():
        raise SystemExit(f"encode-bed: {wav} not found; run `npm run render-bed` first")
    audio, sr = sf.read(wav, dtype="float32", always_2d=True)
    if audio.shape[1] == 1:
        audio = np.repeat(audio, 2, axis=1)
    frames = min(len(audio), round(args.seconds * sr))
    audio = audio[:frames]

    out_audio = BEDS_AUDIO / args.preset
    if out_audio.exists():
        shutil.rmtree(out_audio)
    out_audio.mkdir(parents=True)
    out_data = BEDS_DATA / args.preset
    out_data.mkdir(parents=True, exist_ok=True)

    chunks: list[dict] = []
    files: list[dict] = []
    total = 0
    core_frames = import_piece.CHUNK_FRAMES(sr)
    margin = int(import_piece.CHUNK_MARGIN_S * sr)
    for core_start in range(0, frames, core_frames):
        core_end = min(frames, core_start + core_frames)
        lo, hi = max(0, core_start - margin), min(len(audio), core_end + margin)
        mp3 = import_piece.encode(audio[lo:hi], sr)
        digest = hashlib.sha256(mp3).hexdigest()
        name = f"bed-{len(chunks):03d}-{digest[:8]}.mp3"
        (out_audio / name).write_bytes(mp3)
        url = f"beds/{args.preset}/{name}"
        chunks.append(
            {
                "url": url,
                "start_frame": lo,
                "end_frame": hi,
                "core_start_frame": core_start,
                "core_end_frame": core_end,
                "bytes": len(mp3),
                "sha256": digest,
            }
        )
        files.append({"url": url, "bytes": len(mp3), "sha256": digest})
        total += len(mp3)

    if total > BUDGET_BYTES:
        shutil.rmtree(out_audio)
        raise SystemExit(
            f"encode-bed: {total / 1e6:.1f} MB, over the {BUDGET_BYTES / 1e6:.0f} MB bed budget"
        )

    bed = {
        "preset": args.preset,
        "seed": 1,
        "seconds": frames / sr,
        "sample_rate": sr,
        "encoder_delay_frames": import_piece.ENCODER_DELAY_FRAMES,
        "chunks": chunks,
    }
    (out_data / "bed.json").write_text(json.dumps(bed, indent=2) + "\n")
    (out_data / "files.json").write_text(
        json.dumps({"bed": args.preset, "bytes": total, "files": files}, indent=2) + "\n"
    )
    print(
        f"bed {args.preset}: {frames / sr:.0f} s, {len(chunks)} chunks, "
        f"{total / 1e6:.1f} MB → {out_data.relative_to(ROOT)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
