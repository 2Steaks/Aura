# 05: Layout, overlays and auto-hiding controls

**What to build:** One responsive layout with two arrangements. **Compact** (iPhone-sized portrait): primary controls in the bottom thumb zone, and secondary screens as bottom sheets that dismiss with a swipe down or a visible close control. **Wide** (desktop or tablet landscape): the Listening view centred, a collapsible side-panel area, and secondary screens as side or overlay panels. The layout handles safe areas, notches, the home indicator and dynamic toolbars. Overlay state lives in history, so the back gesture or button closes the top overlay. Play/pause is reachable from every overlay. Controls fade when idle (visible → fading → hidden) and return on any tap, pointer move, key press or focus. Auto-hide is suppressed while focus is inside the controls or an overlay is open. The Settings overlay is the first real overlay, with session timer visibility and the auto-hide delay, persisted to local settings storage. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Compact and wide arrangements with CSS only (tokens, container/media queries, safe-area insets, dynamic viewport units); no component library or CSS-in-JS runtime
- [ ] Overlay system: bottom sheets in compact, panels in wide; swipe-to-dismiss with a visible close equivalent
- [ ] Overlay state reflected in history, and back closes the top overlay instead of leaving the app
- [ ] Play/pause reachable while any overlay is open
- [ ] Idle-state machine for auto-hide; suppressed while focus is inside controls or an overlay is open; configurable delay
- [ ] Settings overlay with timer visibility and auto-hide delay, persisted via the settings store (localStorage-backed)
- [ ] Soft, slow transitions using the motion tokens, honouring reduced-motion
- [ ] App-root tests: compact viewport opens Settings as a bottom sheet and wide as a panel; back closes it; controls hide after the delay and return on key press; hiding is suppressed with focus inside
- [ ] Manually verified on iPhone: one-handed reach, safe areas, swipe dismiss
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated
