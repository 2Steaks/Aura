# 04: App loader, on-demand cache and offline fallback

**Status:** resolved (2026-12-08)

**Blocked by:** 03

- [ ] An app loader like `loadBeatSamples`/`loadRecorded`: fetch and decode the bed on the engine's context, hand the bank to the host; one load per context.
- [ ] Start fetching when Coloured noise is chosen on a phone; until it lands, live synthesis plays; crossfade/take over on arrival or the next start.
- [ ] The service worker caches the chunks on first play; offline before the first fetch stays live, offline after plays the bed.
- [ ] No silence on any failure path.

## Comments

**2026-12-08: the app loads it.** `src/app/noise-bed.ts` fetches and decodes the first chunk once per context and Preset; `EngineHostOptions.loadNoiseBed` + `updateNoiseBed()` load it when the reduced tier and a Preset with a bed are in force, hand it to the engine, and clear it otherwise; the live engine plays until the first chunk lands. App suites (203) pass.
