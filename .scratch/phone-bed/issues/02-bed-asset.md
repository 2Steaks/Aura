# 02: Encode, chunk and ship the bed asset

**Status:** resolved (2026-12-08)

**Blocked by:** 01

- [ ] Reuse the piece encoder/chunker (160 kbps, 30 s cores, 0.5 s margins, SHA-256 names, encoder delay) to write `public/beds/<preset>/` and `src/engine/beds/<preset>/files.json`; ~18 MB, new ~20 MB budget.
- [ ] Service worker runtime cache `aura-noise-beds`; no precache; update `e2e/offline.test.ts` for the bed exclusion and first-play cache.
- [ ] Extend `upload-pieces` (or add `upload-beds`) and `--check`; document in `docs/install.md`.
- [ ] A deterministic regeneration note/test so a design change regenerates the bed.

## Comments

**2026-12-08: the bed is encoded and shipped on demand.** `npm run encode-bed -- deep-focus.soft-noise` wrote 30 chunks (18.6 MB) to `public/beds/deep-focus.soft-noise/` (gitignored) and `src/engine/beds/deep-focus.soft-noise/{bed,files}.json`. `vite.config.ts` adds the `aura-noise-beds` runtime cache and keeps `beds/**` out of the precache; `upload-pieces` includes the bed files and `--check`; `e2e/offline.test.ts` excludes beds from the precache and caches a bed chunk on first fetch (skips a clone without the audio).
