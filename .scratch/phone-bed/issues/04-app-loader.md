# 04: App loader, on-demand cache and offline fallback

**Status:** ready-for-agent

**Blocked by:** 03

- [ ] An app loader like `loadBeatSamples`/`loadRecorded`: fetch and decode the bed on the engine's context, hand the bank to the host; one load per context.
- [ ] Start fetching when Coloured noise is chosen on a phone; until it lands, live synthesis plays; crossfade/take over on arrival or the next start.
- [ ] The service worker caches the chunks on first play; offline before the first fetch stays live, offline after plays the bed.
- [ ] No silence on any failure path.
