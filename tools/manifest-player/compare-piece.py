"""Compare AURA's render of a piece with the studio's (ADR 0027, manifest-player ticket 07, ADR 0030).

    npm run compare-piece -- <piece id>

Reads what `src/engine/manifest/piece-render.test.ts` wrote (`renders/piece-<id>*.wav` and
`-render.json`) and the studio's render of the same stretch, whole and one layer at a time, at the
gain its stream player calibrates, which came in the piece's package (`renders/reference/<id>/`,
unpacked by `npm run import-piece`). Holds the two to the spec's tolerances (spec, "Matching"):
integrated loudness within 0.5 LU and band energies (low, mid, presence, high) within 1 dB, per layer.
Writes `renders/piece-<id>-comparison.json`; exits 1 when a tolerance is missed.

The decisions themselves are held exact elsewhere (`plan.test.ts`); this measures what can only
be measured: the audio after MP3 encoding, resampling and Web Audio's filters and envelopes.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.signal import welch

ROOT = Path(__file__).resolve().parents[2]
RENDERS = ROOT / "renders"
REFERENCE = ROOT / "renders" / "reference"
LOUDNESS_LU = 0.5
BAND_DB = 1.0
BANDS = {"low": (20, 250), "mid": (250, 2000), "presence": (2000, 5000), "high": (5000, 20000)}


def band_db(x: np.ndarray, sr: int) -> dict[str, float]:
    f, p = welch(x.mean(axis=1), fs=sr, nperseg=8192)
    return {name: float(10 * np.log10(max(1e-20, p[(f >= lo) & (f < hi)].sum()))) for name, (lo, hi) in BANDS.items()}


def integrated_lufs(x: np.ndarray, sr: int) -> float:
    return float(pyln.Meter(sr).integrated_loudness(x))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("piece")
    args = ap.parse_args(argv)

    meta = json.loads((RENDERS / f"piece-{args.piece}-render.json").read_text())
    ref = REFERENCE / args.piece
    reference = json.loads((ref / "reference.json").read_text())
    calibration = reference["gain_db"]
    sr, start, seconds = meta["sample_rate"], meta["start_s"], meta["seconds"]
    assert (start, seconds) == (reference["start_s"], reference["seconds"]), "AURA rendered another stretch"
    skip = int(round((meta["offset_s"] + meta["fade_in_s"] + 2) * sr))   # AURA's run delay and fade-in
    trim = int(round((meta["fade_in_s"] + 2) * sr))

    def studio(name: str) -> np.ndarray:
        x, rate = sf.read(str(ref / f"{name}.flac"), always_2d=True)
        assert rate == sr, f"the studio's {name}.flac is {rate} Hz"
        return x

    def aura(name: str) -> np.ndarray:
        x, rate = sf.read(str(RENDERS / f"{name}.wav"), always_2d=True)
        assert rate == sr, f"{name}.wav is {rate} Hz"
        return x[skip: skip + int(round(seconds * sr)) - trim]

    print(f"  AURA's player held at most {meta.get('peak_decoded_mb')} MB of decoded audio")
    report = {"piece": args.piece, "start_s": start, "seconds": seconds, "calibration_db": calibration,
              "peak_decoded_mb": meta.get("peak_decoded_mb"),
              "tolerance": {"loudness_lu": LOUDNESS_LU, "band_db": BAND_DB}, "layers": {}, "ok": True}
    for solo in [None, *meta["layers"]]:
        key = solo or "whole"
        theirs = studio(solo or "whole")[trim:]
        ours = aura(f"piece-{args.piece}" + (f"--{solo}" if solo else ""))
        n = min(len(theirs), len(ours))
        theirs, ours = theirs[:n], ours[:n]
        lufs = {"aura": integrated_lufs(ours, sr), "studio": integrated_lufs(theirs, sr)}
        bands_a, bands_p = band_db(ours, sr), band_db(theirs, sr)
        diff = {b: round(bands_a[b] - bands_p[b], 2) for b in BANDS}
        # how alike the two are sample for sample, at the best lag within ±50 ms (an MP3 decoder may
        # add its delay); for information, not a tolerance
        # over the loudest 30 s (a sparse event layer can be silent for a minute at a time)
        block = 30 * sr
        energy_by_block = [float(np.sum(ours[i:i + block] ** 2)) for i in range(0, max(1, n - block), block)]
        i0 = int(np.argmax(energy_by_block)) * block
        a, p = ours[i0:i0 + block].mean(axis=1), theirs[i0:i0 + block].mean(axis=1)
        lags = range(-int(0.05 * sr), int(0.05 * sr) + 1, 1)
        spec = np.fft.rfft(a, 2 * len(a)) * np.conj(np.fft.rfft(p, 2 * len(p)))
        xc = np.fft.irfft(spec)
        best = max(lags, key=lambda k: xc[k])
        energy = float(np.sqrt(np.sum(a ** 2) * np.sum(p ** 2)))
        corr = float(xc[best] / energy) if energy > 0 else float("nan")
        ok = abs(lufs["aura"] - lufs["studio"]) <= LOUDNESS_LU and all(abs(d) <= BAND_DB for d in diff.values())
        report["layers"][key] = {
            "lufs": {k: round(v, 2) for k, v in lufs.items()},
            "loudness_diff_lu": round(lufs["aura"] - lufs["studio"], 2),
            "band_diff_db": diff, "correlation": round(corr, 4), "lag_samples": best, "ok": ok,
        }
        report["ok"] &= ok
        print(f"  {key}: AURA {lufs['aura']:.2f} LUFS, studio {lufs['studio']:.2f} "
              f"({lufs['aura'] - lufs['studio']:+.2f} LU); bands "
              + ", ".join(f"{b} {d:+.2f} dB" for b, d in diff.items())
              + f"; correlation {corr:.3f} at {best:+d} samples" + ("" if ok else "  ✗"))
    out = RENDERS / f"piece-{args.piece}-comparison.json"
    out.write_text(json.dumps(report, indent=2) + "\n")
    print(f"{'✓ within' if report['ok'] else '✗ outside'} the spec's tolerances: {out.relative_to(ROOT)}")
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
