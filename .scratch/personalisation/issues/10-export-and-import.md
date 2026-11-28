# 10: Export and import

**What to build:** I can export all my personal data as one readable JSON file to inspect, back up or move to another device myself, and import such a file to restore or transfer my profile. A bad file can never damage my existing data, and AURA is honest that nothing syncs automatically.

**Blocked by:** 07, 09

**Status:** implemented (manual check in desktop Chrome PENDING)

- [x] Export: one JSON document with schema version, export timestamp, app version, settings, events, sessions and favourites; the derived profile is included for readability only
- [x] Import validates structure and schema version; malformed, truncated or newer-than-supported files are rejected with a clear message and existing data unchanged
- [x] Import replaces all data atomically, only after the user confirms; the profile is recomputed from imported events (the included profile is ignored); merging is not supported
- [x] Shell exposes export (file download) and import (file picker plus confirmation), with copy stating that data stays on this device and doesn't sync between devices
- [x] Facade tests: export→reset→import gives an identical profile, bias, history and favourites; each kind of invalid file is rejected and leaves data untouched; a failure partway through import leaves the prior data intact
- [ ] Manually verified: export file downloads and imports successfully in desktop Chrome

## Comments

**2026-11-28, implemented.**

- **Code.** `src/personalisation/transfer.ts`, with schema version 1.
- **Facade.** `exportData`, `checkImport` (summary or reason, changes nothing) and `importData`.
- **Atomic replace.** `replaceAll` is one IndexedDB transaction over every store. Event ids are kept, so the undo and lock order survives.
- **Partial failure.** Tested with a duplicate event id that passes validation, so the store aborts midway.
- **Shell.** Downloads the file; picks a file, checks it, confirms with a summary, then imports.
- **App version.** Injected from package.json via Vite's `define` (`__APP_VERSION__`, `src/app/app-version.ts`).
- **Not done:** the manual check in desktop Chrome (download a file, then import it).
