# 09: Favourites

**What to build:** Save the current Soundscape as a named favourite: Mode, Preset id, macro values and any advanced Layer/Parameter overrides. You can also favourite a Preset straight from the explorer. A Favourites overlay lists them, and you can start one with a single tap, rename it or delete it. Starting a favourite applies its settings through the facade with a fresh seed, so it feels familiar but never loops. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 03, 08

**Status:** ready-for-agent

- [ ] Save-current-Soundscape action with a name prompt
- [ ] Favourite toggle in the explorer
- [ ] Favourites overlay: list, start, rename, delete
- [ ] Starting a favourite restores Mode, Preset, macros and overrides through the facade
- [ ] Persisted through the favourites repository (in-memory now, IndexedDB in handoff 6)
- [ ] App-root tests: save → list shows it with the right values; start calls the facade with the stored values; rename and delete update the repository
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated
