# 05: Ratings, soundscape fingerprint and control adjustments as signals

**What to build:** I can like or dislike what I'm hearing right now. The rating is attached to a snapshot of the actual sound at that moment, not just the mode name, so AURA learns which characteristics I responded to. My manual adjustments during playback (turning movement down, raising intensity) also count as preference signals, so AURA learns without my having to rate things.

**Blocked by:** 02, 03

**Status:** implemented (manual browser check PENDING)

- [x] Soundscape fingerprint derived from the engine's read-only state snapshot: mode, seed, normalised position of each preference dimension, active textures with levels
- [x] Like/dislike stores the fingerprint and votes along each dimension relative to the mode's default position
- [x] Manual control adjustments during a session are recorded as signals on their own dimension; repeated adjustments carry more weight than a single tweak
- [x] Explicit directional feedback outweighs control adjustments, which outweigh like/dislike, per the evidence-model constants
- [x] Rating causes no audible change at the moment of rating
- [x] Shell exposes like/dislike
- [x] Facade tests: repeated likes of low-movement fingerprints produce a negative movement bias; one control adjustment shifts less than a consistent pattern; explicit feedback wins when it conflicts with implicit signals

## Comments

**2026-11-28, implemented.**

- **Fingerprint.** `src/personalisation/fingerprint.ts`, built from the engine snapshot. The snapshot gained `appliedMacros`, so positions include the learned lean.
- **Ratings.** Vote along the fingerprint, weighted by distance from the design; centred dimensions get no vote.
- **Adjustments.** One vote per settled drag (1.5 s), on preference macros only.
- **Weights.** Directional 1 > adjustment 0.6 > rating 0.4.
- **No change at rating time.** The adapter never re-applies the bias on a rating.
- **Not done:** the manual check in the browser.
- **Note for tuning:** an adjustment both changes the sound now (the macro) and leans future sessions (the vote). Within a session, a lean re-applied later adds to the listener's own macro setting. Both are clamped by the macro's travel and the Mode's cap, but listening should check that it never feels like AURA overshooting the listener's adjustment.
