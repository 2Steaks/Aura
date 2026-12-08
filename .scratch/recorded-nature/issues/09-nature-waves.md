# 09: Nature: waves from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] aura-studio: curate originals (CC0 / CC BY), write `nature-waves`, render an hour, report and repetition check, blind A/B against AURA's synthesised waves.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the waves synthesis.

## Comments

**2026-12-07, takes chosen; originals not yet downloaded.** Screened 692 sea/surf previews: many meet the peak allowance (rolling waves are dense). Chosen for a calm-to-moderate shore: fs-174763 (Pacific Ocean, tim.kahn, CC BY, 512 s), fs-511009 (Gulf of Mexico, felix.blume, CC0, 601 s), fs-352058 (North Sea at night, pulswelle, CC BY, 638 s), fs-667010 (Baltic Sea, pulswelle, CC0, 843 s). Others that passed: fs-436409 (incoming tide, CC0, 39 min), fs-826440, fs-708976, fs-550847. Freesound's 500 requests a day ran out (the screening spent them), so the downloads wait for it to reset. Next: download, screen in full, regions to about 25 minutes (30 MB), build `nature-waves`, level, A/B. The nature tests expect waves to move more than 8 dB in a minute and more than wind: real waves break and wash, so they should.

**2026-12-08, queued for the next download window.** The four chosen takes are in `.scratch/recorded-nature/screens/download-queue.tsv` after thunder; `fetch-next.sh` downloads and catalogues them (no segments: a bed). Rerun it after the daily limit resets.

**2026-12-08, downloaded and catalogued.** All four takes (fs-174763, fs-511009, fs-352058, fs-667010) are in `../aura-studio/assets/originals/` and in its catalogue, whole-file. Next: screen them in full, cut regions to about 25 minutes, build `nature-waves` in aura-studio, level and A/B.
