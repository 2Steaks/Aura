# 04: Nature: rain from recordings

**Status:** done (2026-12-07)

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [x] soundscape-skills: curate originals (CC0 / CC BY), write `nature-rain`, render an hour, report and repetition check, blind A/B against AURA's synthesised rain.
- [x] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [x] Owner signs off in the app; import as approved; delete the rain synthesis.

## Comments

**2026-12-07, rev 3 drafted, not imported.** `../soundscape-skills/examples/nature-rain/` (status `review`): a bed of three light-to-moderate takes (fs-169031, fs-183162, fs-536843's first 155 s pass) and a heavier layer (fs-870823, fs-870824) swelling into showers twice in a 30-minute cycle. An hour: no near repeats (< 120 s); AURA's player within 0.02 LU of soundscape-skills. Rejected on screening: fs-663666 (rumble, anti-phase), fs-398425 (wind gusts up to +14 dB; a candidate for leaves or wind), fs-643742, fs-422052, fs-678435 (rumble, handling), fs-405630 (too bright).

Imported as a draft and played in AURA, it failed the Nature Soundscape's acceptance: true peak −1.2 dBFS (bar −5), limiter 8% (bar 5%), presence 31% (bar 25%). The owner kept the bar: choose calmer takes (ADR 0029). Peak-to-loudness per 70 s slice (bar ≤ 15 dB): fs-870823 12.8, fs-870824 20.1, fs-183162 23.5, fs-398425 19, fs-169031 31, fs-536843 32. Limiting the drops was tried and dropped. The draft was removed from AURA again so Nature plays its synthesis until rain passes.

Next: screen for steady, diffuse takes (PLR ≤ 15 in every slice) from previews, fetch originals of the passes, rebuild the bed on them, darken the master tilt for presence, re-import, level (`NATURE_RECORDING_GAIN_DB`, −1 for rev 3), A/B.

**2026-12-07, rev 7 imported as a draft; passes.** The owner reopened the peak bar (natural peaks up to the −1 dBFS ceiling, ADR 0029). Bed: three takes of rain under trees in the Amazon by felix.blume (MKH50/30 MS, CC0): fs-673949 whole, fs-673950 0–98 s, fs-673947 60–170 s, chosen for peaks ≤ ~18 dB over their loudness per slice (limiter idle); fs-673958 dropped (L/R −0.04: mono fold-down lost 3.1 dB). Heavier layer: fs-870823 alone. Master tilt −1.75 dB/oct (presence under 25%). Showers peak at −18, bed drift 1.5 dB: minute-to-minute loudness spans 2.2 dB (was 3). An hour: no near repeats. 11.1 MB. Levelled in Relax at −1 dB (`NATURE_RECORDING_GAIN_DB`): soloed about −21 LUFS, the Nature Soundscape about −21.3; both inside their windows by only 0.2–0.5 dB, so a different stretch could tip one: the next fix, if it does, is to measure over a longer span, not to flatten the rain further. Every nature, acceptance (audit seeds too) and recorded-source test passes.

Blind A/B for the owner: `../soundscape-skills/evaluations/listening-tests/ab-011/index.html` (four trials, recorded against synthesised, through AURA in Relax, level-matched, FLAC). Renders: `AURA_WRITE_RENDERS=1 AURA_NATURE_AB=rain npx vitest run src/audition/nature-ab.test.ts`. Then: sign-off, the manifest to `approved`, re-import without `--draft`, delete the rain synthesis.

**2026-12-07, shipped.** Owner's blind A/B ab-011: the recording chosen in 4 of 4, fidelity 5 against 3, comfort 4 against 2; signed off on it. Manifest `approved`, imported without `--draft`, the synthesis deleted. `recorded-source.test.ts` holds every grid source to synthesis or an approved recording. Upload with `npm run upload-pieces` before the deploy that ships it.
