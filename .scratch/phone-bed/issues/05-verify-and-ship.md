# 05: Reduced-tier tests, A/B and the phone check

**Status:** ready-for-agent

**Blocked by:** 03, 04

- [ ] Reduced-tier Coloured noise with the bed: acceptance/character/long-run, colour-field corners, loudness/presence; full-tier suites unchanged.
- [ ] Bed-specific two-cycle repetition with max lag covering 900 s; record the accepted repeat; joins/periodicity.
- [ ] Offline/e2e: bed not precached, runtime-cached, offline before/after; build/precache completeness.
- [ ] Performance: live vs bed offline and on the phone.
- [ ] Blind owner A/B (live vs bed, level-matched) and ≥30 min listening on headphones and phone speaker; phone check under load; record in the listening log.
- [ ] `npm run verify`; CHANGELOG/development-status/known-limitations/roadmap/user guide.

## Comments

**2026-12-08, automation done; the phone and the ears remain.** The new engine tests cover the synthetic and real beds (910 s render, no clicks/silence, source reported, leaving the Preset returns to live); the app suites pass; `npm run verify` passes (typecheck, lint, every Vitest suite, build, and 64 e2e tests across Chromium, Firefox and WebKit), including the bed's precache exclusion and first-play runtime cache. **PENDING:** the owner's Android Chrome check under load and the blind live-vs-bed A/B.
