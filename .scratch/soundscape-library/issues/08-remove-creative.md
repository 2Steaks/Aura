# 08: Remove the Creative Mode

**Status:** ready-for-agent

**Blocked by:** the in-progress `audio-engine` merge on `beats`. Do before 02 and 04 so they build on four Modes, not five.

Decided 2026-11-30 (ADR 0023). About 30 files reference it.

- [ ] Engine: drop `creative` from `MODE_IDS`, its `ModeDefinition`, flagship and Scenes (`catalogue.ts`), `creative.test.ts`, and its cases in the acceptance, distinctness, transitions, macros, evolution, conductor, control and stop-time tests. Keep the distinctness test meaningful with three (then four with ADHD) Modes.
- [ ] Storage migration (`src/personalisation/`, `src/app/storage.ts`): sessions naming `creative` keep their history, marked as a retired Mode; favourites of Creative Soundscapes are dropped with a one-time notice; profile weights for it are discarded. The same rules apply to imported profiles (`transfer.ts`). Tests for each.
- [ ] App: `copy.ts`, Mode selector, favourites, history, visual mapping, and the Creative colour token in `tokens.css`.
- [ ] e2e: `startup`, `features`, `favourites`.
- [ ] Docs: delete `docs/modes/creative.md`; update the glossary, architecture, audio-engine, user guide, changelog and development status. Mark `.scratch/sound-design/issues/07-creative-soundscape.md` as `wontfix`.
- [ ] `npm run verify` green.
