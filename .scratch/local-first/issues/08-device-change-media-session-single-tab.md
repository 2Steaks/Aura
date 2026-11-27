# 08: Device changes, Media Session and single-tab playback

**What to build:** When headphones unplug or Bluetooth swaps, AURA fades to a paused state with one-tap resume instead of suddenly playing from the phone speaker; listeners can choose "continue" instead. Lock-screen and media keys control playback and show AURA and the current mode. Two AURA tabs never play on top of each other.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Media device change during playback fades to `device-changed`, with a resume prompt (default policy)
- [ ] Device-change policy setting (pause / continue), set through the controller and stored as a preference
- [ ] Media Session metadata (AURA, current mode) and play/pause actions mapped to request play and request pause, where supported
- [ ] Playing in one tab fades any other playing AURA tab to `paused` (BroadcastChannel)
- [ ] Tests (fake adapter): device change under each policy; a second tab's play message pauses this one with no discontinuity; Media Session actions drive state
- [ ] ADR: device-change default policy and why
- [ ] Typecheck, lint, tests and build pass
