# 11: Nature: crickets becomes Night (owls over night air), from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] aura-studio: curate originals (CC0 / CC BY), write `nature-crickets`, render an hour, report and repetition check, blind A/B against AURA's synthesised crickets.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the crickets synthesis.

## Comments

**2026-12-08, the owner: instead of crickets, nighttime sounds: owls, and other typical night sounds that bring comfort.** Chosen (owner): owls, and very faint crickets. Not wanted: frogs, a nightingale. The cell keeps the id `crickets`; the listener will see "Night". Design: a quiet bed of rural night air with a thin, far-off insect hum (much quieter than today's Crickets), and an intermittent event layer of tawny owl calls (one every minute or two, distance, azimuth and level varied; sometimes an answer from elsewhere, a trigger), modelled on `examples/ocean`'s event layer (width 1: AURA doesn't play narrower yet). Candidates (search only; downloads wait for Freesound's daily limit): bed fs-832221 (Chmuche, nocturnal ambience with tawny owl and insects, CC0, 24-bit, 245 s), fs-203598 (crickets and tawny owl, CC0, 96 kHz, 140 s); owls fs-243806 (YleArkisto, BY, 259 s), Benboncan's fs-80318, fs-72060, fs-64544, fs-116663 (BY, 16-bit), fs-688869 and fs-867131 (short, CC0). Screen: owl calls cut into clean phrases (`catalogue add --segments auto`), no traffic or voices under them; the bed at the peak allowance, crickets faint.

**2026-12-08, queued for the next download window.** The two beds (fs-832221, fs-203598) and the seven owl takes are in `.scratch/recorded-nature/screens/download-queue.tsv` after waves; `fetch-next.sh` downloads them and catalogues the owl takes with `--segments auto`. Rerun after the daily limit resets.

**2026-12-08, downloaded and catalogued.** The two beds (fs-832221, fs-203598, whole-file) and all seven owl takes (fs-243806, fs-80318, fs-72060, fs-64544, fs-116663, fs-688869, fs-867131, cut with `--segments auto`) are in `../aura-studio/assets/originals/` and its catalogue. Next: screen the owl phrases for traffic and voices, then build the Night piece in aura-studio.
