# 08: Nature: leaves becomes a windy forest, from recordings

**Status:** done (2026-12-08); follow-up: a second long take

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] soundscape-skills: curate originals (CC0 / CC BY), write `nature-leaves`, render an hour, report and repetition check, blind A/B against AURA's synthesised leaves.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the leaves synthesis.

## Comments

**2026-12-07, nothing usable yet; leaves stays synthesised.** About 90 candidates screened (tags leaves, rustling, trees): rustling leaves are transient, and the takes within the peak allowance are plain wind (fs-104485, fs-456411, used for wind's draft; fs-105272, fs-478644). Worth retrying with professional library material, or the owner's own recording of a canopy.

**2026-12-08, the owner: the synthesised leaves "sound absolutely terrible"; make the cell a windy forest.** The cell keeps the id `leaves` (saved settings, trims, manifests); the listener will see "Windy forest" once it ships (`NATURE_NAMES`). `nature-leaves` rev 3 in soundscape-skills: fs-104485 (strong wind in a deciduous wood, NT4 in a blimp, CC BY) played straight through (order sequential: random slices of one 7-minute take came back within two minutes 53 times an hour; with fs-456411's short regions, 79), only its own gusts (no artificial swell: ab-013's "swarm of bees"), slow 1 dB drift. An hour: no near repeats; within-minute movement 5–14 dB, natural; but minute-to-minute loudness spans 5.4 dB, too wide for the grid. Imported as a draft (8.4 MB), levelled at −3.3 dB, nature tests pass. Blind A/B against the synthesised leaves: `../soundscape-skills/evaluations/listening-tests/ab-014/`. Next: fs-105272 (strong wind at a forest edge, Harz, 10 min, CC BY; within the peak allowance; L/R about 0, so watch the mono test) when Freesound's daily download limit allows; random order over two long takes should keep minutes level and repeats far apart.

**2026-12-08, shipped.** Owner's blind A/B ab-014: the windy forest chosen in 4 of 4, fidelity 5 against 1, comfort 5 against 1; signed off. `nature-leaves` rev 3 `approved`, imported without `--draft`, the leaves synthesis (`leaves.ts`, `leaves-generator.ts`, the `leaves` generator kind) deleted; the cell shows as "Windy forest" (`NATURE_NAMES`). Follow-up: add fs-105272 (when downloads allow) as a rev 4 in random order over two long takes, to even out the 5.4 dB minute-to-minute spread; re-run the owner's A/B if it changes the character.
