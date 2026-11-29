# 16: Documentation deliverables

**What to build:** The final document set, accurate to the shipped code, for a new user, a returning owner and a future developer.

**Blocked by:** 15

**Status:** done

- [x] Installation instructions: run locally, build, and install the PWA on iOS, Android and desktop
- [x] Architecture documentation matches the shipped module boundaries and seams
- [x] Audio engine documentation: signal path, layer contract, modulation, gain staging, loudness targets, fade constants, and each mode's design and frequency envelope
- [x] User guide: modes, controls, timers, personalisation and data controls, with no scientific or health claims
- [x] Known limitations: background playback, iOS quirks, storage eviction, no sync, plus anything carried over from 15
- [x] Future roadmap prioritised by listening-experience value
- [x] Changelog, development-status document, GLOSSARY.md and CLAUDE.md updated to the final state
- [x] Final typecheck, lint, tests, end-to-end tests and production build pass, and the results are recorded

## Comments

- 2026-11-29: Written ahead of 15 (blocked on a person), at the owner's instruction to keep building. The known limitations carry 15's open items as "not run"; fold in whatever 15 finds. New: `docs/install.md`, `docs/user-guide.md`, `docs/audio-engine.md`; updated: architecture (shipped layout, facade, section 14), known limitations, roadmap (future roadmap), glossary, CLAUDE.md, changelog, status. Final verify recorded in the status document.
