# 02: Encode, chunk and ship the bed asset

**Status:** ready-for-agent

**Blocked by:** 01

- [ ] Reuse the piece encoder/chunker (160 kbps, 30 s cores, 0.5 s margins, SHA-256 names, encoder delay) to write `public/beds/<preset>/` and `src/engine/beds/<preset>/files.json`; ~18 MB, new ~20 MB budget.
- [ ] Service worker runtime cache `aura-noise-beds`; no precache; update `e2e/offline.test.ts` for the bed exclusion and first-play cache.
- [ ] Extend `upload-pieces` (or add `upload-beds`) and `--check`; document in `docs/install.md`.
- [ ] A deterministic regeneration note/test so a design change regenerates the bed.
