# 02: Plan fixtures from soundscape-skills

**Status:** resolved

**Blocked by:** handoff H1 (the `plan` command)

- [x] `tools/manifest-player/fixtures.sh` runs `python -m soundscape plan` in `../soundscape-skills` for Rainfall and Woodland Endless, three seeds each (the manifest's own and two others), over [0, 3600 s) and around a cycle boundary, into `src/engine/manifest/fixtures/<piece>-<seed>.plan.json`.
- [x] Record the plan's `engine_decisions_version`; ticket 03's test fails if a fixture's version differs from the one the port implements.

## Comments

**2026-12-04, done.** `tools/manifest-player/fixtures.sh` writes 12 plans: Rainfall (seeds 42, 7, 20261204) and Woodland Endless (20261130, 7, 20261204), each over [0, 3600 s) and as a separate 60 s window around the first cycle boundary (1200 s, 900 s), at the manifest's 48 kHz. `plans.json` records `engine_decisions_version` (1), numpy (2.5.5) and the soundscape-skills commit (c33bae7: Rainfall rev 5, Woodland Endless rev 12, both on the Freesound originals). The script refuses to run off arm64 and runs Prettier over its output, which changes whitespace only.
