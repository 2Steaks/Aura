# 02: Listening-audit helpers

**What to build:** Extend the shared audio-assertion library with the measurements the listening audit needs. Add perceived loudness (K-weighted, gated integrated loudness, LUFS-style), repetition detection (autocorrelation of short-term loudness and spectral-centroid envelopes), band-energy ratios for sub, low, low-mid, presence and air, and stereo checks (mono-sum level loss, inter-channel correlation). Each helper must be shown to catch the defect it exists for.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Loudness helper returns integrated loudness for a rendered buffer; tests confirm a known level difference between two synthetic signals is measured within tolerance
- [ ] Repetition helper flags a buffer built by looping a short segment, and passes a non-repeating evolving signal
- [ ] Band-energy helper reports ratios for the five bands; tests confirm a harsh presence-heavy signal and a sub-heavy signal are identified
- [ ] Stereo helper flags an out-of-phase stereo signal (large mono-sum loss, negative correlation) and passes a mono-safe signal
- [ ] All helpers work on facade renders through the existing offline harness; no helper inspects engine internals
