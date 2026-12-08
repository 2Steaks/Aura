# 07: Nature: wind from recordings

**Status:** wontfix for now (2026-12-07): wind stays synthesised

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] soundscape-skills: curate originals (CC0 / CC BY), write `nature-wind`, render an hour, report and repetition check, blind A/B against AURA's synthesised wind.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the wind synthesis.

## Comments

**2026-12-07, rev 6 imported as a draft; passes.** `../soundscape-skills/examples/nature-wind/`: a bed of three takes (fs-450142 arctic wind CC0, fs-456411 wind in trees CC0 at 0–95 and 370–430 s where the mic stayed clear, fs-104485 strong wind in a deciduous wood, NT4 in a blimp, CC BY) gusting ±4.5 dB on 5–12 s, and a stronger layer (fs-104485) rising into windier spells twice a cycle. Dropped: fs-393567 (dunes, L/R about 0: the bed lost 2.35 dB in mono). Tuning: slow drift moved whole minutes (spread up to 5.6 dB); short gusts move within each minute (median 7 dB) and keep minutes within 3.3 dB (p10–p90 1.6). An hour: no near repeats. 13.5 MB. Levelled in Relax at −3.1 dB (soloed −21.1 LUFS). Rejected on screening: two "wind-noise" uploads that are filtered white noise, a ghost effect, a desert soundscape with music, processed and indoor takes.

Blind A/B: `../soundscape-skills/evaluations/listening-tests/ab-013/index.html`.

**2026-12-07, the owner's blind A/B ab-013: the synthesis won.** Synthesis chosen in 3 of 4 trials; the recording rated lower for comfort in all four (2–3 against 3–4); in the one trial it won on realism, the owner heard "a swarm of bees". No tonal buzz in the recording (its spectral peaks no stronger than the synthesis's); the likely cause is the ±4.5 dB swell every 5–12 s added to meet the nature tests' "wind moves at least 3 dB a minute", which on broadband wind reads as swarming. Owner's call: leave wind synthesised. The draft is removed from AURA; `nature-wind` rev 6 stays in soundscape-skills (status `review`). If it is ever retried: no artificial drift, natural gusts only, and the movement test relaxed for a recorded wind.
