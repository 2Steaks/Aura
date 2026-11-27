# 03: Session history with checkpoints and crash recovery

**What to build:** Every listening session is recorded locally, and history reflects real listening even when the tab is killed or the OS discards the page. History never claims more listening than actually happened.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Sessions begin, checkpoint and end operations on the Local Store
- [ ] Session begins on play, is checkpointed about every 30 seconds while playing, and ends on stop
- [ ] A session left open by a killed page is closed on next launch, using its last checkpoint as the end time
- [ ] Session history list visible in the UI (fitting the existing UI language)
- [ ] Contract tests: begin → checkpoint → end round-trip; an unclosed session is closed at its last checkpoint on reopen; works on the in-memory fallback
- [ ] Typecheck, lint, tests and build pass
