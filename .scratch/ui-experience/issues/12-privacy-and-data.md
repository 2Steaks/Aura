# 12: Privacy and data

**What to build:** A Privacy & data overlay that explains plainly what's stored, that it stays on this device, and why. It states clearly that data does not sync between devices. You can inspect your stored data in readable form, export it as a versioned JSON file, import a previously exported file (validated and previewed, then applied only after you confirm), and delete all data after confirming. It uses a single data-management interface. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 06, 09, 11

**Status:** ready-for-agent

- [ ] Storage explanation, including the explicit no-sync statement
- [ ] Readable data inspection (settings, favourites, Session history, Profile)
- [ ] Export downloads a versioned JSON envelope
- [ ] Import validates the file, shows a preview of what will change, and applies only after confirmation; invalid files show a calm error
- [ ] Delete-all with a confirmation step, which empties every repository
- [ ] App-root tests: export contains all repository data; a valid import previews then applies; an invalid import is rejected with no changes; delete-all empties the repositories
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated
