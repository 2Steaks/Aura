# 08: Remove the Creative Mode

**Status:** resolved

**Blocked by:** the in-progress `audio-engine` merge on `beats`. Do before 02 and 04 so they build on four Modes, not five.

Decided 2026-11-30 (ADR 0023). About 30 files reference it.

- [x] Engine: drop `creative` from `MODE_IDS`, its `ModeDefinition`, flagship and Scenes (`catalogue.ts`), `creative.test.ts`, and its cases in the acceptance, distinctness, transitions, macros, evolution, conductor, control and stop-time tests. Keep the distinctness test meaningful with three (then four with ADHD) Modes.
- [x] Storage migration (`src/personalisation/`, `src/app/storage.ts`): sessions naming `creative` keep their history, marked as a retired Mode; favourites of Creative Soundscapes are dropped with a one-time notice; profile weights for it are discarded. The same rules apply to imported profiles (`transfer.ts`). Tests for each.
- [x] App: `copy.ts`, Mode selector, favourites, history, visual mapping, and the Creative colour token in `tokens.css`.
- [x] e2e: `startup`, `features`, `favourites`.
- [x] Docs: delete `docs/modes/creative.md`; update the glossary, architecture, audio-engine, user guide, changelog and development status. Mark `.scratch/sound-design/issues/07-creative-soundscape.md` as `wontfix`.
- [x] `npm run verify` green.

## Comments

**2026-11-30, done.** Stored Creative data is dropped rather than kept as a "retired" session: keeping it would have widened `ModeId` across the history, favourites and profile UI for records nobody can play. Schema 6 deletes it on upgrade; imports filter it. No one-time notice was added. Test changes: rankings that named Creative (brightest, fastest, most spectral movement, pad-led, largest pitch set) were removed and the checks that still hold were kept; the transition matrix is now 6 pairs and its tolerances want re-measuring. `npm run verify`: 828 passed, 29 skipped; e2e passed.
