# 04: Nature: rain from recordings

**Status:** done (2026-12-07)

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [x] aura-studio: curate originals (CC0 / CC BY), write `nature-rain`, render an hour, report and repetition check, blind A/B against AURA's synthesised rain.
- [x] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [x] Owner signs off in the app; import as approved; delete the rain synthesis.

## Comments

**2026-12-07, rev 3 drafted, not imported.** `../aura-studio/examples/nature-rain/` (status `review`): a bed of three light-to-moderate takes (fs-169031, fs-183162, fs-536843's first 155 s pass) and a heavier layer (fs-870823, fs-870824) swelling into showers twice in a 30-minute cycle. An hour: no near repeats (< 120 s); AURA's player within 0.02 LU of aura-studio. Rejected on screening: fs-663666 (rumble, anti-phase), fs-398425 (wind gusts up to +14 dB; a candidate for leaves or wind), fs-643742, fs-422052, fs-678435 (rumble, handling), fs-405630 (too bright).

Imported as a draft and played in AURA, it failed the Nature Soundscape's acceptance: true peak −1.2 dBFS (bar −5), limiter 8% (bar 5%), presence 31% (bar 25%). The owner kept the bar: choose calmer takes (ADR 0029). Peak-to-loudness per 70 s slice (bar ≤ 15 dB): fs-870823 12.8, fs-870824 20.1, fs-183162 23.5, fs-398425 19, fs-169031 31, fs-536843 32. Limiting the drops was tried and dropped. The draft was removed from AURA again so Nature plays its synthesis until rain passes.

Next: screen for steady, diffuse takes (PLR ≤ 15 in every slice) from previews, fetch originals of the passes, rebuild the bed on them, darken the master tilt for presence, re-import, level (`NATURE_RECORDING_GAIN_DB`, −1 for rev 3), A/B.

**2026-12-07, rev 7 imported as a draft; passes.** The owner reopened the peak bar (natural peaks up to the −1 dBFS ceiling, ADR 0029). Bed: three takes of rain under trees in the Amazon by felix.blume (MKH50/30 MS, CC0): fs-673949 whole, fs-673950 0–98 s, fs-673947 60–170 s, chosen for peaks ≤ ~18 dB over their loudness per slice (limiter idle); fs-673958 dropped (L/R −0.04: mono fold-down lost 3.1 dB). Heavier layer: fs-870823 alone. Master tilt −1.75 dB/oct (presence under 25%). Showers peak at −18, bed drift 1.5 dB: minute-to-minute loudness spans 2.2 dB (was 3). An hour: no near repeats. 11.1 MB. Levelled in Relax at −1 dB (`NATURE_RECORDING_GAIN_DB`): soloed about −21 LUFS, the Nature Soundscape about −21.3; both inside their windows by only 0.2–0.5 dB, so a different stretch could tip one: the next fix, if it does, is to measure over a longer span, not to flatten the rain further. Every nature, acceptance (audit seeds too) and recorded-source test passes.

Blind A/B for the owner: `../aura-studio/evaluations/listening-tests/ab-011/index.html` (four trials, recorded against synthesised, through AURA in Relax, level-matched, FLAC). Renders: `AURA_WRITE_RENDERS=1 AURA_NATURE_AB=rain npx vitest run src/audition/nature-ab.test.ts`. Then: sign-off, the manifest to `approved`, re-import without `--draft`, delete the rain synthesis.

**2026-12-07, shipped.** Owner's blind A/B ab-011: the recording chosen in 4 of 4, fidelity 5 against 3, comfort 4 against 2; signed off on it. Manifest `approved`, imported without `--draft`, the synthesis deleted. `recorded-source.test.ts` holds every grid source to synthesis or an approved recording. Upload with `npm run upload-pieces` before the deploy that ships it.

**2026-12-11, reopened: a lighter rain (paused).** Owner: "rain should be less heavy". Auditioned in `../aura-studio/out/`, all rejected:
- `rain-audition.wav`: the shipped rain against the Amazon bed without showers and three lighter outdoor takes (fs-536843, fs-169031, fs-183162, loudest drops trimmed to PLR 20). Owner: "not exactly relaxing. I want that, happy to be a warm cosy house but can hear the rain outside".
- `rain-indoor-audition.wav`: five indoor takes from Freesound previews (811826 open window, 854805 Réunion window, 788338 apartment, 137292 skylight, 833924 roof window) and the Amazon rain processed as heard through a closed window. Owner: "all way too heavy".

The brief is now: inside a warm, cosy house, hearing a *light* rain outside; sparse drops on the window, not a steady downpour hiss. Those clips were level-matched at the shared level, which also reads as heavy; next time, present them at the level they'd ship at (a light rain may sit a few dB under the shared −22 LUFS, as the wind does by the owner's ear). Next: finish the light/drizzle search (`screens/prescreen-rain-light.txt`, stopped part-way; drop "heavy", "storm", "shower"), then audition at ship level. Scripts: scratchpad `indoorscan.py`, `rainlim.py`, `indoorize.py` (session-local).

**2026-12-11, closed: the current rain stays.** After a third audition (`../aura-studio/out/rain-light-audition.wav`: nine light/drizzle takes, indoors and at windows, played 4 dB under the shared level), the owner chose to keep the shipped rain: "I'd like to stick with the rain we currently have … let's keep it." No further rain work.
