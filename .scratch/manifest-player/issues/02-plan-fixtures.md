# 02: Plan fixtures from soundscape-skills

**Status:** ready-for-agent

**Blocked by:** handoff H1 (the `plan` command)

- [ ] `tools/manifest-player/fixtures.sh` runs `python -m soundscape plan` in `../soundscape-skills` for Rainfall and Woodland Endless, three seeds each (the manifest's own and two others), over [0, 3600 s) and around a cycle boundary, into `src/engine/manifest/fixtures/<piece>-<seed>.plan.json`.
- [ ] Record the plan's `engine_decisions_version`; ticket 03's test fails if a fixture's version differs from the one the port implements.
