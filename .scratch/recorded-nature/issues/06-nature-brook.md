# 06: Nature: brook from recordings

**Status:** done (2026-12-07)

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [x] soundscape-skills: curate originals (CC0 / CC BY), write `nature-brook`, render an hour, report and repetition check, blind A/B against AURA's synthesised brook.
- [x] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [x] Owner signs off in the app; import as approved; delete the brook synthesis.

## Comments

**2026-12-07, rev 1 imported as a draft; passes.** `../soundscape-skills/examples/nature-brook/`: one bed of five small streams, re-cut and re-ordered each 30-minute cycle with 8 s crossfades: fs-164894 (Trapper Creek, tim.kahn, CC BY), fs-504690 (felix.blume, Schoeps MS 96 kHz, CC0), fs-556841 (klau78, CC0), fs-833141 (gregwht, CC BY), fs-857799 (tosha73, CC BY). Screened from 263 previews: 24 met the peak allowance outright, as running water does. Every take: PLR 12–15.5 dB, no bursts, level within 3 dB. An hour: no near repeats, minute-to-minute loudness within 1.6 dB. 29.5 MB (budget 30). Levelled in Relax at −2.8 dB. Three CC BY credits, now listed in Settings (`creditLines` takes recorded Nature sources).

Blind A/B: `../soundscape-skills/evaluations/listening-tests/ab-012/index.html`.

**2026-12-07, shipped.** Owner's blind A/B ab-012: the recording chosen in 4 of 4, fidelity 5 against 3, comfort 4 against 2; signed off on it. Manifest `approved`, imported without `--draft`, the synthesis deleted. `recorded-source.test.ts` holds every grid source to synthesis or an approved recording. Upload with `npm run upload-pieces` before the deploy that ships it.
