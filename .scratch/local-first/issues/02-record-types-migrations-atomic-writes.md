# 02: Remaining record types, migrations and atomic writes

**What to build:** Everything personal that AURA keeps (presets, feedback/ratings and the personal sound profile) persists durably. Data shapes can evolve without losing history. A crash mid-write never leaves a half-written profile. Any interim persistence from earlier phases is carried over, so nobody loses data when this lands.

**Blocked by:** 01

**Status:** done

- [x] Presets (list, get, save, delete), feedback (add, list) and profile (get, save) on the Local Store interface, for both implementations
- [x] A saved preset survives reload in the UI; personalisation reads and writes its profile and feedback through the Local Store
- [x] Versioned migration framework: ordered steps, migration log in the meta store
- [x] Writes spanning several record types are atomic (single transaction)
- [x] Open connection closes itself on versionchange, so a second tab never blocks an upgrade
- [x] Interim persistence from handoffs 2–5 (if any) migrated on first run, with no change to personalisation behaviour
- [x] Quota and write failures surface as a typed Local Store error; playback is never interrupted by a storage failure
- [x] Contract tests: round-trip of every record type; migration from every earlier schema version yields valid current data; atomic failure applies nothing; a versionchange from a second connection doesn't block an upgrade
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Implemented with ticket 01. Presets are favourites and feedback is the event log, both already on the store; the profile is derived from the events and deliberately not stored (ADR 0012, 0014). Migrations are ordered steps logged in a meta store. The interim persistence carried over is the interface settings from localStorage.
