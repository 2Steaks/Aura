# 01: numpy's generator, ported bit for bit

**Status:** resolved

**Blocked by:** none

The Python engine draws every decision from `rng_for(seed, *keys)` (`soundscape/render/dist.py`): `np.random.default_rng([seed, crc32(str(k)) ...])`, a `SeedSequence` feeding `PCG64`. Port it to `src/engine/manifest/numpy-random.ts`.

- [ ] `SeedSequence` from a list of uint32 entropy words (numpy's hashmix/mix, pool size 4), `generate_state` to 128-bit PCG64 state and increment.
- [ ] `PCG64`: 128-bit LCG with XSL-RR output, in BigInt (or two-word arithmetic if BigInt proves too slow for the call rate).
- [ ] `random()` (53-bit double), `uniform(a, b)`, `integers(low, high)` exactly as numpy's Generator does them (Lemire's bounded method, the 32-bit path with its buffered half-words where the range fits in 32 bits), `choice(list)`.
- [ ] `rngFor(seed, ...keys)` with `zlib.crc32` of each key's string form.
- [ ] Conformance fixtures from real numpy (`tools/manifest-player/rng-fixtures.py` writes `src/engine/manifest/fixtures/rng.json`: many seeds and key lists, the first draws of each method, ranges that hit both integer paths). A test compares every value exactly.

Not yet: `normal`, `standard_normal`, `exponential` (ziggurat; ticket 10).

## Comments

**2026-12-04, done.** `src/engine/manifest/numpy-random.ts`, held to real numpy 2.5.5 by `numpy-random.test.ts` (16 streams, 24 interleaved calls each, all exact; fixtures from `tools/manifest-player/rng-fixtures.py`, which loads `rng_for` from `../soundscape-skills` itself). Found on the way: numpy on arm64 computes `uniform` as `low + range * x` **fused** (one rounding; 8 of the fixtures' uniform draws differ from the unfused result in the last bit). The port fuses exactly (BigInt, one rounding). numpy on x86-64 doesn't fuse, so plan fixtures and reference renders must come from an arm64 machine (noted in the handoff); the difference is a last-bit one, inaudible, but it would break the exact conformance test.
