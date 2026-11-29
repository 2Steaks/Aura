# 04: Export and import

**What to build:** A listener can export all their data to one file, keep it as a backup or move it to another device or browser, and import it there, with no cloud involved. A bad file can never damage existing data, and nothing is replaced without seeing what's in the file and confirming.

**Blocked by:** 02, 03

**Status:** done (manual check pending)

- [x] Export file: single dated JSON file (for example `aura-profile-2026-11-27.json`) with format identifier, schema version, app version, export timestamp and one section per record type; no device identifiers
- [x] Export uses the Web Share API with a file where supported (iOS share sheet), otherwise a Blob download
- [x] Import phase 1, validate: parse, check the format identifier, reject newer schema versions, migrate older versions in memory, type-check every record with hand-written guards (no schema library)
- [x] Import phase 2, apply: show a summary (counts of presets, sessions, ratings, export date), and after confirmation replace all record types in one transaction
- [x] Clear, distinct messages for not-an-AURA-file, invalid/corrupt, and newer-version files
- [x] App reflects imported data immediately, without a reload
- [x] Contract tests: export → import into a fresh store gives identical data; invalid, foreign, truncated and newer-version files are rejected with the right error and leave existing data untouched; a failure partway applies nothing
- [x] ADR: import replaces rather than merges, and why
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Most of this was built in personalisation ticket 10 and UI ticket 12 (validation, preview, atomic replace, distinct messages). Added here: the iOS share sheet, the ratings count, an in-memory migration hook for older file layouts (none yet: schema 1 is the first), and ADR 0015. The file is named `aura-personal-data-<date>.json` (the spec's name was an example).
