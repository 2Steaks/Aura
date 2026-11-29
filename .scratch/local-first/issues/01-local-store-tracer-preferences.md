# 01: Local Store tracer: preferences persist end to end

**What to build:** The thinnest complete path through the Local Store. A listener changes a real preference (for example master volume), reloads, and it's still set. When IndexedDB is unavailable (for example a private window), AURA still works and says calmly that nothing will be saved. Source: `.scratch/local-first/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Local Store factory returns an IndexedDB-backed implementation (via `idb`), or an in-memory implementation with the same interface when IndexedDB is unavailable
- [x] Schema v1 with a meta store recording the schema version; status reports which implementation is active and the schema version
- [x] Preferences get/update exposed through the Local Store interface; no other module touches IndexedDB
- [x] One real preference wired through the UI adapter and persisting across reload
- [x] "Nothing will be saved" notice shown when the in-memory fallback is active
- [x] localStorage limited to a typed, try/catch-guarded accessor for small UI conveniences; app renders correctly when it's empty or throws
- [x] Shared contract test suite (Vitest browser mode, real IndexedDB, unique database per test) runs against both implementations: round-trip, survives close and reopen (IndexedDB only)
- [x] `idb` recorded in the dependency strategy with its rationale
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Implemented together with ticket 02, by extending the personalisation store (ADR 0014) rather than adding a new module on `idb`. The preference wired through is the whole interface settings object (Mode, macros, volume and the rest). localStorage keeps only typed conveniences (`src/app/conveniences.ts`). Manual check of a refusing private window pending.
