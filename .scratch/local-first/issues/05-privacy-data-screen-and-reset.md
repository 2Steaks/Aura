# 05: Privacy and data screen, plus reset

**What to build:** A calm, plain-language privacy and data screen where a listener sees what AURA stores, that all of it stays on this device and doesn't sync, how much space it uses and whether it's persistent. From there they can export, import, or reset just their profile or everything.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Storage explanation: what is stored, where, and that it never leaves the device
- [ ] Explicit statement that data does not sync between devices or browsers; manual export/import is the only transfer
- [ ] iOS note: Safari may clear data for web apps that aren't installed and haven't been used for a while; installing to the Home Screen and exporting regularly protects it (shown where relevant)
- [ ] Status: storage usage estimate, persistence granted or not, active implementation (fallback flagged)
- [ ] Persistent storage requested at a meaningful moment (first saved preset or first session end), not on first load
- [ ] Reset with scope (profile only, which keeps presets; or everything), explicit confirmation, export offered first; app returns to a clean working default immediately, without a reload
- [ ] Calm warnings for quota and write errors surfaced from the Local Store
- [ ] No scientific claims and no implication of sync anywhere in the copy
- [ ] Contract tests: reset(profile) keeps presets; reset(everything) empties all stores
- [ ] Typecheck, lint, tests and build pass
