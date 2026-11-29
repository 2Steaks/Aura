# 06: Stereo movement and mono safety

**What to build:** Spatial movement feels slow, wide and alive without being disorienting, and the soundscape holds its balance on a single speaker or mono Bluetooth device. Limit movement depth and rate, keep very low frequencies centred, and lock it in with audit tests.

**Blocked by:** 01, 02

**Status:** done (listening pending)

- [x] An audit test confirms the mono sum of each mode loses no more than the agreed small level amount
- [x] An audit test confirms inter-channel correlation stays above the mono-safe floor across a long render, at maximum movement setting
- [x] Low-frequency content is centred, and a test confirms the sub band has near-total inter-channel correlation
- [ ] The listening log records a headphone and a single-speaker check per mode
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: `src/engine/modes/character.test.ts`. Found that the low end wasn't centred at maximum movement and added mono bass below 100 Hz on the master bus. The listening items need a person.
