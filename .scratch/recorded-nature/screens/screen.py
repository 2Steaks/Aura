"""screen.py <wav>...: a bed's screening numbers per 20 s window: level, L/R correlation, share of energy <150 Hz and >6 kHz, and loud one-offs (1 s peaks 10 dB over the window median)."""
import sys, numpy as np, soundfile as sf
for path in sys.argv[1:]:
    x, sr = sf.read(path, dtype='float32', always_2d=True)
    if x.shape[1] > 2: x = x[:, :2]
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    w = 20 * sr
    print(f"== {path.split('/')[-1]}  {len(x)/sr:.0f}s {sr}Hz")
    rows = []
    for i in range(0, len(x) - w + 1, w):
        seg = x[i:i+w]; m = seg.mean(1)
        rms = 20*np.log10(np.sqrt((m**2).mean())+1e-12)
        corr = np.corrcoef(seg[:,0], seg[:,1])[0,1]
        spec = np.abs(np.fft.rfft(m[:sr*4] * np.hanning(sr*4)))**2
        f = np.fft.rfftfreq(sr*4, 1/sr); tot = spec.sum()
        lo = spec[f<150].sum()/tot; hi = spec[f>6000].sum()/tot
        sec = m[:len(m)//sr*sr].reshape(-1, sr); pk = 20*np.log10(np.sqrt((sec**2).mean(1))+1e-12)
        spikes = int((pk > np.median(pk) + 10).sum())
        rows.append((i/sr, rms, corr, lo, hi, spikes))
    for t, rms, corr, lo, hi, sp in rows:
        print(f"  {t:5.0f}s {rms:6.1f}dB corr{corr:5.2f} <150 {lo:4.0%} >6k {hi:4.0%} {'spikes '+str(sp) if sp else ''}")
    r = np.array([r[1] for r in rows]); print(f"  level range {r.min():.1f} to {r.max():.1f} dB, std {r.std():.1f}")
