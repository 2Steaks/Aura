# 05: Ratings, soundscape fingerprint and control adjustments as signals

**What to build:** I can like or dislike what I'm hearing right now. The rating is attached to a snapshot of the actual sound at that moment, not just the mode name, so AURA learns which characteristics I responded to. My manual adjustments during playback (turning movement down, raising intensity) also count as preference signals, so AURA learns without my having to rate things.

**Blocked by:** 02, 03

**Status:** ready-for-agent

- [ ] Soundscape fingerprint derived from the engine's read-only state snapshot: mode, seed, normalised position of each preference dimension, active textures with levels
- [ ] Like/dislike stores the fingerprint and votes along each dimension relative to the mode's default position
- [ ] Manual control adjustments during a session are recorded as signals on their own dimension; repeated adjustments carry more weight than a single tweak
- [ ] Explicit directional feedback outweighs control adjustments, which outweigh like/dislike, per the evidence-model constants
- [ ] Rating causes no audible change at the moment of rating
- [ ] Shell exposes like/dislike
- [ ] Facade tests: repeated likes of low-movement fingerprints produce a negative movement bias; one control adjustment shifts less than a consistent pattern; explicit feedback wins when it conflicts with implicit signals
