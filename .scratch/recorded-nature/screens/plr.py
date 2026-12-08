"""plr.py <wav>[:start-end] ...: peak-to-loudness ratio (4x true peak over integrated LUFS) per 70 s slice; AURA's bar is <= 15 dB."""
import sys, numpy as np, soundfile as sf, pyloudnorm as pl
from scipy.signal import resample_poly
for arg in sys.argv[1:]:
    path, _, rng = arg.partition(':')
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    if rng:
        a, b = map(float, rng.split('-')); x = x[int(a*sr):int(b*sr)]
    meter = pl.Meter(sr); W = 70*sr; out = []
    for i in range(0, max(1, len(x)-W+1), 35*sr):
        s = x[i:i+W]; lufs = meter.integrated_loudness(s)
        tp = 20*np.log10(np.abs(resample_poly(s, 4, 1, axis=0)).max()+1e-12)
        out.append(tp - lufs)
    out = np.array(out)
    print(f'{path.split("/")[-1]}{":"+rng if rng else ""}: PLR median {np.median(out):.1f}, worst {out.max():.1f} dB, slices <=15: {np.mean(out<=15):.0%}  ({len(out)} slices)')
