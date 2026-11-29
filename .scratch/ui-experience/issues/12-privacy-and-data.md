# 12: Privacy and data

**What to build:** A Privacy & data overlay that explains plainly what's stored, that it stays on this device, and why. It states clearly that data does not sync between devices. You can inspect your stored data in readable form, export it as a versioned JSON file, import a previously exported file (validated and previewed, then applied only after you confirm), and delete all data after confirming. It uses a single data-management interface. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 06, 09, 11

**Status:** done (manual check pending)

- [x] Storage explanation, including the explicit no-sync statement
- [x] Readable data inspection (settings, favourites, Session history, Profile)
- [x] Export downloads a versioned JSON envelope
- [x] Import validates the file, shows a preview of what will change, and applies only after confirmation; invalid files show a calm error
- [x] Delete-all with a confirmation step, which empties every repository
- [x] App-root tests: export contains all repository data; a valid import previews then applies; an invalid import is rejected with no changes; delete-all empties the repositories
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-29: Implemented with one data-management module (`src/app/privacy/data.ts`) over the personalisation facade and the UI settings repository. The personal-data file keeps its schema; the interface settings travel in it as `interfaceSettings` (made safe by `readSettings` on import). Confirmations are inline, not modal, so play/pause stays reachable. Manual check of a real download and file pick on desktop and iPhone pending.
