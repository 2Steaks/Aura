# 06: Recorded stems, re-sequenced

**Status:** resolved (2026-11-30): engine, loading and the first set (Evening); listening pending

**Blocked by:** 01

Recorded music as phrases the engine shuffles and cross-fades over a generative bed (ADR 0023).

- [ ] Set the per-Soundscape size budget and file format (Opus/AAC vs WAV; Safari support) before composing.
- [ ] Engine: a stem Layer that schedules phrases from the seeded Random source, with no repeat within the last N, equal-power cross-fades, key-aware so it sits on the Mode's root.
- [ ] Build step: loudness-normalise stems to the Mode's target; precache them; e2e checks offline play and cache size.
- [ ] Prototype one Soundscape (compose with the music-production skill), render 15 min, run the audio assertions, and listen before adding more.
