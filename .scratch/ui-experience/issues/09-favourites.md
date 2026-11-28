# 09: Favourites

**What to build:** Save the current Soundscape as a named favourite: Mode, Preset id, macro values and any advanced Layer/Parameter overrides. You can also favourite a Preset straight from the explorer. A Favourites overlay lists them, and you can start one with a single tap, rename it or delete it. Starting a favourite applies its settings through the facade with a fresh seed, so it feels familiar but never loops. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 03, 08

**Status:** done

- [x] Save-current-Soundscape action with a name prompt
- [x] Favourite toggle in the explorer
- [x] Favourites overlay: list, start, rename, delete
- [x] Starting a favourite restores Mode, Preset, macros and overrides through the facade
- [x] Persisted through the favourites repository (in-memory now, IndexedDB in handoff 6)
- [x] App-root tests: save → list shows it with the right values; start calls the facade with the stored values; rename and delete update the repository
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented on the personalisation facade (the favourites repository, IndexedDB already), which gained a name, `renameFavourite` and the listener's overrides. Starting a favourite uses a fresh Seed as this spec asks, not personalisation 07's exact replay (which stays available in the module): a favourite then keeps its character without opening identically every time. It applies the Mode's current learned bias rather than the one saved. The explorer's favourite action is offered for the Soundscape playing only, because a favourite keeps what was heard (its fingerprint), which a Preset not playing doesn't have. Overrides come from the advanced panel (ticket 10).
