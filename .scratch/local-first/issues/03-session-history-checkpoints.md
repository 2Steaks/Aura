# 03: Session history with checkpoints and crash recovery

**What to build:** Every listening session is recorded locally, and history reflects real listening even when the tab is killed or the OS discards the page. History never claims more listening than actually happened.

**Blocked by:** 01

**Status:** done (manual check pending)

- [x] Sessions begin, checkpoint and end operations on the Local Store
- [x] Session begins on play, is checkpointed about every 30 seconds while playing, and ends on stop
- [x] A session left open by a killed page is closed on next launch, using its last checkpoint as the end time
- [x] Session history list visible in the UI (fitting the existing UI language)
- [x] Contract tests: begin → checkpoint → end round-trip; an unclosed session is closed at its last checkpoint on reopen; works on the in-memory fallback
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Begin, checkpoint and end existed (`startSession`, `touchSession`, `endSession`) with recovery at the last checkpoint; this ticket made checkpoints every 30 s (was 60) and on `visibilitychange` to hidden. History is UI ticket 06's screen.
