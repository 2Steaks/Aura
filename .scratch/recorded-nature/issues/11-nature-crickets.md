# 11: Nature: crickets becomes Night (owls over night air), from recordings

**Status:** done (shipped 2026-12-11)

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [x] aura-studio: curate originals (CC0 / CC BY), write `nature-crickets`, render an hour, report and repetition check, blind A/B against AURA's synthesised crickets.
- [x] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [x] Owner signs off in the app; import as approved; delete the crickets synthesis.

## Comments

**2026-12-08, the owner: instead of crickets, nighttime sounds: owls, and other typical night sounds that bring comfort.** Chosen (owner): owls, and very faint crickets. Not wanted: frogs, a nightingale. The cell keeps the id `crickets`; the listener will see "Night". Design: a quiet bed of rural night air with a thin, far-off insect hum (much quieter than today's Crickets), and an intermittent event layer of tawny owl calls (one every minute or two, distance, azimuth and level varied; sometimes an answer from elsewhere, a trigger), modelled on `examples/ocean`'s event layer (width 1: AURA doesn't play narrower yet). Candidates (search only; downloads wait for Freesound's daily limit): bed fs-832221 (Chmuche, nocturnal ambience with tawny owl and insects, CC0, 24-bit, 245 s), fs-203598 (crickets and tawny owl, CC0, 96 kHz, 140 s); owls fs-243806 (YleArkisto, BY, 259 s), Benboncan's fs-80318, fs-72060, fs-64544, fs-116663 (BY, 16-bit), fs-688869 and fs-867131 (short, CC0). Screen: owl calls cut into clean phrases (`catalogue add --segments auto`), no traffic or voices under them; the bed at the peak allowance, crickets faint.

**2026-12-08, queued for the next download window.** The two beds (fs-832221, fs-203598) and the seven owl takes are in `.scratch/recorded-nature/screens/download-queue.tsv` after waves; `fetch-next.sh` downloads them and catalogues the owl takes with `--segments auto`. Rerun after the daily limit resets.

**2026-12-08, downloaded and catalogued.** The two beds (fs-832221, fs-203598, whole-file) and all seven owl takes (fs-243806, fs-80318, fs-72060, fs-64544, fs-116663, fs-688869, fs-867131, cut with `--segments auto`) are in `../aura-studio/assets/originals/` and its catalogue. Next: screen the owl phrases for traffic and voices, then build the Night piece in aura-studio.

**2026-12-10, built as rev 1.** Bed: a 10-minute excerpt of Lasdimot's NC Night Forest 2 (fs-582264, BY; its sibling fs-405515, the owner's first pick, is a 27.8 s looped upload). Owls: tawny owl phrases from fs-64544 and fs-72060 (BY), about one bout every three minutes (owner: owls fairly infrequent), with a rarer distant answer.

**2026-12-11, rev 2 and 3.** The owner heard an animal behind rev 1: nine catalogued owl phrases held another animal or low rumbles and were dropped from the studio catalogue (rev 2). The owner still disliked an animal in the North Carolina bed, so rev 3 uses a bed picked by ear from six level-matched candidates: a summer night's insects in Cortambert, France (fs-614513, nicotep, CC0, 272 s, scanned whole), side baked at 60% (`night-fr-272`), played as random stretches with 10 s crossfades, 5 dB lower so the owls stay about 11 dB clear. Owner: "sounds good". 1 h stream: −26.73 LUFS, TP −2.3, seam 0.0.

**2026-12-11, shipped.** The owner's blind A/B ab-017: the recording chosen in 4 of 4; fidelity 5 against 3, listening comfort 5 against 3. `nature-crickets` rev 3 approved (studio 1393de2); imported without `--draft`; levelled −1.8 dB (`NATURE_RECORDING_GAIN_DB.crickets`); the crickets synthesis (`crickets.ts`, `crickets-generator.ts`, the `crickets` generator kind) deleted; the bus tests that needed a synthesised worklet source now use the fire. Recordings 16.8 MB. **Phone listen PENDING.**
