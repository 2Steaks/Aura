# 09: Nature: waves from recordings

**Status:** done (shipped 2026-12-11)

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [x] aura-studio: curate originals (CC0 / CC BY), write `nature-waves`, render an hour, report and repetition check, blind A/B against AURA's synthesised waves.
- [x] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [x] Owner signs off in the app; import as approved; delete the waves synthesis.

## Comments

**2026-12-07, takes chosen; originals not yet downloaded.** Screened 692 sea/surf previews: many meet the peak allowance (rolling waves are dense). Chosen for a calm-to-moderate shore: fs-174763 (Pacific Ocean, tim.kahn, CC BY, 512 s), fs-511009 (Gulf of Mexico, felix.blume, CC0, 601 s), fs-352058 (North Sea at night, pulswelle, CC BY, 638 s), fs-667010 (Baltic Sea, pulswelle, CC0, 843 s). Others that passed: fs-436409 (incoming tide, CC0, 39 min), fs-826440, fs-708976, fs-550847. Freesound's 500 requests a day ran out (the screening spent them), so the downloads wait for it to reset. Next: download, screen in full, regions to about 25 minutes (30 MB), build `nature-waves`, level, A/B. The nature tests expect waves to move more than 8 dB in a minute and more than wind: real waves break and wash, so they should.

**2026-12-08, queued for the next download window.** The four chosen takes are in `.scratch/recorded-nature/screens/download-queue.tsv` after thunder; `fetch-next.sh` downloads and catalogues them (no segments: a bed). Rerun it after the daily limit resets.

**2026-12-08, downloaded and catalogued.** All four takes (fs-174763, fs-511009, fs-352058, fs-667010) are in `../aura-studio/assets/originals/` and in its catalogue, whole-file. Next: screen them in full, cut regions to about 25 minutes, build `nature-waves` in aura-studio, level and A/B.

**2026-12-11, the owner chose the Pacific; built as rev 1.** All four takes screened whole: no gulls, voices, boats or persistent hum (some low rumble under 90 Hz in the two pulswelle takes); the North Sea take has sharp splashes 22–26 dB over its loudness and little swell. A level-matched audition of the four (`../aura-studio/out/ocean-audition.wav`): the owner chose A, the Pacific (fs-174763, tim.kahn, CC BY, 512 s). Rev 1: that take alone, side baked at 75% (`ocean-pac-512`, mono loss 1.0 dB), high-passed at 70 Hz, random 60 s regions with crossfades (the take is short). 5-min render: all checks pass, TP −10.6, transient 2.3, high band 0.3%. It moves about 6 dB a minute (2 s windows), not the synthesis's 8+: a calm shore, so the nature test's waves expectation follows the recording, as rain and the brook's did.

**2026-12-11, shipped.** The owner's blind A/B ab-018: the recording chosen in 4 of 4; fidelity 5 against 1, listening comfort 5 against 1. 1 h stream: −26.31 LUFS, TP −10.6, seam 0.0. `nature-waves` rev 1 approved (studio bac300d); imported without `--draft`; levelled −2.9 dB (`NATURE_RECORDING_GAIN_DB.waves`); the waves synthesis (`waves.ts`) deleted; the bus tests that soloed waves without recordings now use the wind. Recordings 10.1 MB. Typecheck, lint and 157 nature and listening tests pass; the full verify was skipped at the owner's request. **Phone listen PENDING.**

**2026-12-12, rev 2 shipped: gentle lapping waves.** The owner on rev 1: "ocean, needs to just be waves, with not much bg noise … it conflicts with wind too much"; then "I just want some gentle waves like nighttime waves. Not big, not crashing, just gentle". Rejected: `../aura-studio/out/ocean-waves-audition.wav` (the Pacific, the Baltic, both with the wash expanded down, two more surf takes: all too much background). From `ocean-gentle-audition.wav` (six gentle shores) the owner chose D, freekit's "Waves Lapping On The Shore" (fs-808575, CC BY), then asked for a second take to alternate: freekit's "Waves Lapping On Seashore" (fs-863051), same shore near Sunderland. Bed `ocean-lap-190` (192.7 s; the second take narrowed and EQ-matched), played in order. Studio c2494fe, approved by ear ("all good"), no blind A/B. Import conformance +0.01 LU, correlation 0.99; 7 chunks, 4.0 MB; `NATURE_RECORDING_GAIN_DB.waves` −2.9 → −3.6 (the bed is 0.67 dB louder). The movement test now bounds Ocean at 8–18 dB (lapping, about 13). Typecheck and the nature and listening tests pass; full verify not run. Next: `npm run upload-pieces` before the deploy, then a phone listen.
