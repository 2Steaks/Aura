# 02: Remaining record types, migrations and atomic writes

**What to build:** Everything personal that AURA keeps (presets, feedback/ratings and the personal sound profile) persists durably. Data shapes can evolve without losing history. A crash mid-write never leaves a half-written profile. Any interim persistence from earlier phases is carried over, so nobody loses data when this lands.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Presets (list, get, save, delete), feedback (add, list) and profile (get, save) on the Local Store interface, for both implementations
- [ ] A saved preset survives reload in the UI; personalisation reads and writes its profile and feedback through the Local Store
- [ ] Versioned migration framework: ordered steps, migration log in the meta store
- [ ] Writes spanning several record types are atomic (single transaction)
- [ ] Open connection closes itself on versionchange, so a second tab never blocks an upgrade
- [ ] Interim persistence from handoffs 2–5 (if any) migrated on first run, with no change to personalisation behaviour
- [ ] Quota and write failures surface as a typed Local Store error; playback is never interrupted by a storage failure
- [ ] Contract tests: round-trip of every record type; migration from every earlier schema version yields valid current data; atomic failure applies nothing; a versionchange from a second connection doesn't block an upgrade
- [ ] Typecheck, lint, tests and build pass
