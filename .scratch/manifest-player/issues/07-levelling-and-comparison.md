# 07: Levelling, acceptance and the comparison with Python

**Status:** ready-for-agent

**Blocked by:** 04, 05

- [ ] Recipe compile: a piece's static gain lands the whole at the Mode's target; acceptance is the Mode's profile with Nature's high (≤ 15%) and presence (≤ 25%) ceilings.
- [ ] `npm run soundscape` also writes the piece alone (music silent) to `renders/piece-<id>.wav`, and compares it with soundscape-skills' stream render of the same seed and start: per layer integrated loudness within 0.5 LU, band energies within 1 dB, results in `renders/piece-<id>-comparison.json`.
- [ ] A 15-minute render passes the audio assertions (clicks, peaks, NaN, repetition).
