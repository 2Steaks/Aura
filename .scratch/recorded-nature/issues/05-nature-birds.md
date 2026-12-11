# 05: Nature: birds from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] aura-studio: curate originals (CC0 / CC BY), write `nature-birds`, render an hour, report and repetition check, blind A/B against AURA's synthesised birds.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the birds synthesis.

**2026-12-08, built and in review; the owner's A/B is pending.** Screened 37 dawn-chorus candidates (`prescreen-birds-bed.txt`) and 26 single-species takes (`prescreen-birds-events.txt`). Downloaded and catalogued: beds fs-573080 (CC0) and fs-341635 (BY); species fs-771263 (blackbird, CC0), fs-250863 (song thrush, BY), fs-350594 (robin, BY — its entry was a stale lossy preview, re-added from the downloaded 24-bit WAV), fs-57059 (wren, BY — 17 dB quieter than the rest, compensated in its layer gain), fs-243807 (thrush nightingale, BY). Rejected: fs-571473 and fs-70892 (machine tone). The piece is `../aura-studio/examples/nature-birds/` (status review): two bed takes played sequentially, one fixed-territory event layer per species. 3600 s stream: −26.11 LUFS, true peak −2.3, cycle seam 0.0, no near repeats (0 within 120 s; the takes return only at lags ≥780 s). 180 s render: loudness error 0.0, transient 10.9 ≤12, LRA 8.85 ≤10; audibility over the bed: blackbird −0.6, song thrush +0.3, robin +6.0, wren +7.4, nightingale −3.3 dB. Next: draft import into AURA, the owner's blind A/B (ab-015) and sign-off.

**2026-12-08, budget correction and final levels.** The first package was 42 MB at 160 kbps against AURA's 30 MB Nature download budget — over even with two beds. Final: one bed take (fs-573080; the second was dropped) and the wren trimmed to 215 s (`wren-first215`, 32 of fs-57059's 97 phrases, catalogued as a local edit with its CC BY credit), about 25 MB. The one-bed chorus returns about every nine minutes; the owner's A/B must judge whether that is audible. Wren events re-levelled to +7.4 dB over the bed. Final: 3600 s stream −26.42 LUFS, true peak −2.4, seam 0.0, 0 near repeats; 180 s render loudness error 0.0, true peak −2.36, transient 10.9 ≤12, LRA 9.44 ≤11; audibility blackbird +1.6, song thrush +4.8, robin +6.8, wren +7.4, nightingale −2.3 dB.

**2026-12-08, the nightingale did not survive the import's conformance check.** The thrush nightingale (fs-243807) was built as a fifth species, but its encoded phrase at 139.1–145.05 s has a peaky crest that MP3 raised by 0.7 dB; because AURA peak-normalises event phrases, the layer's solo render came out 0.6 LU quieter than the studio's lossless reference — just over `compare-piece`'s 0.5 LU bar (bands stayed within 1.0 dB). Not a port fault: the piece's plan conformance passes exactly. Rev 1 ships four species; rev 2 can add the nightingale with an asset whose encoded crest is stable, or when the compare can account for lossy encoding.

**2026-12-08, two host checks changed the design.** The Nature bus's spectral-balance guardrail (at most 15% of energy above 4 kHz) rejected the first build: a real dawn chorus is 35–39% above 4 kHz, far brighter than the synthesised sources. Layer and master low-passes at 4 kHz bring it to 13.5% while keeping the songbirds' body, and the piece still passes AURA's import conformance. The first bed take (fs-573080, CC0) also failed the mono fold-down check (3.2 dB loss against a 2 dB ceiling; the take's channels are decorrelated), so the bed is now fs-341635 (BY, 485 s), whose 0.48 correlation folds down cleanly. Revision 1 is imported as a draft, conformance clean; four species, nightingale deferred to rev 2.

**2026-12-08, A/B built.** `../aura-studio/evaluations/listening-tests/ab-015/index.html` (four trials, recorded vs synthesised, through AURA in Relax, level-matched, FLAC).

**2026-12-09, shipped.** The owner's blind A/B ab-015: the recorded chorus chosen in 4 of 4; fidelity 5 against 2–3, listening comfort 5 against 1–3. `nature-birds` rev 1 approved; imported without `--draft`; the birds synthesis (`birds.ts`, `birds-generator.ts` and the `birds` generator kind) deleted; the synthetic-scene test now uses crickets. Recordings 20.6 MB; conformance clean. A thrush nightingale and a settling log were deferred to rev 2. **Phone listen PENDING.**

**2026-12-10, a calmer rev 2 tried and rejected.** The owner heard the Morning birds as "too frantic". A rev 2 brought the song thrush down about 10 dB (its phrases peaked ~11 dB over the other singers) and thinned all four singers by about 40%; compared level-matched against rev 1 (`../aura-studio/out/morning-birds-rev{1,2}.wav`), the owner preferred rev 1. Rev 1 stays approved and shipped; rev 2 was discarded uncommitted.
