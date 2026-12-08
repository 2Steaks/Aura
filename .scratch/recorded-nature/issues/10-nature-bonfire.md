# 10: Nature: bonfire from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] aura-studio: curate originals (CC0 / CC BY), write `nature-bonfire`, render an hour, report and repetition check, blind A/B against AURA's synthesised bonfire.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the bonfire synthesis.

**2026-12-08, built and in review; the owner's A/B is pending.** Screened 16 campfire candidates (`prescreen-bonfire.txt`). Downloaded and catalogued: bed fs-213804 (CRAFTCREST campfire rear, BY); crackle events fs-299272 (Yle campfire, BY) and fs-809834 (CC0); the settling shift uses fs-213804. Rejected: fs-40699 and fs-213803 (wind and hum), fs-299266 and fs-347706 (wind and hum), fs-637524 (one segment), fs-556230 (fake crackle) and fs-563129 (music). The piece is `../aura-studio/examples/nature-bonfire/` (status review): roar bed played sequentially, crackle bursts clustered at 4–9/min, a settling shift every 3–10 min; the continuous bed's width is 1 for AURA's player. 3600 s stream: −26.67 LUFS, true peak −2.3, cycle seam 0.0, no near repeats (0 within 120 s; the steady roar's windows match each other at long lags, which is the texture itself). 180 s render: loudness error 0.04, transient 6.6 ≤12, LRA 2.69 ≤10; crackles −1.4 dB and settling −0.5 dB over the bed. The click metric counts the fire's own crackles (41 in 180 s). Next: draft import into AURA, the owner's blind A/B (ab-016) and sign-off.

**2026-12-08, port fix and rev-1 scope.** The first imports failed twice. AURA's player marked the continuous fire bed unsupported because every catalogue segment of fs-213804 is shorter than the player's 30 s segment, even though the whole 419.5 s recording is long enough; the studio's engine falls back to the whole take, so the port now does too (`src/engine/manifest/player.ts`, with two regression tests). The compare then showed the bed 1.1 LU loud: the import's `take_rms` measured the decoded MP3 cores without skipping the encoder delay; fixed in `tools/manifest-player/import-piece.py` to measure the samples the player plays. A separate settling-log layer was dropped from rev 1: its single event in the comparison window drifted 1.0 LU after MP3 encoding (the same crest effect that dropped the birds' nightingale), so the fire's own heavier crackles carry it. Rev 1: bed fs-213804 + crackle layer fs-299272/fs-809834.

**2026-12-08, imported as a listening draft; one conformance miss recorded.** AURA's whole render is within the import's tolerances (+0.27 LU, bands ≤0.73 dB), but the bed layer soloed measures about +0.9–1.1 dB in the presence/high bands against the studio's lossless reference — MP3 encoding of the fire's crackles plus the continuous-layer render path — just over `compare-piece`'s 1.0 dB band bar. A 7 kHz low-pass on the bed and other reference stretches did not close it; the whole mix stays inside tolerance. The draft is in AURA for the owner's A/B; the approved import is blocked until this is resolved or consciously waived.

**2026-12-08, final stream evidence.** The last hour stream of the shipped draft (bed low-passed at 7 kHz, no settling layer): −26.48 LUFS, true peak −2.3, cycle seam 0.0, no near repeats (0 within 120 s). The A/B is built as ab-016.

**2026-12-08, A/B built.** `../aura-studio/evaluations/listening-tests/ab-016/index.html` (four trials, recorded vs synthesised, through AURA in Relax, level-matched, FLAC).
