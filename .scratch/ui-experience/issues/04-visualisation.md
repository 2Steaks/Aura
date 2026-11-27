# 04: Visualisation

**What to build:** A full-bleed, flowing, organic visualisation behind the Listening view, driven by the engine's live parameters. A pure visual mapping function turns the state snapshot (plus time and a reduced-motion flag) into bounded, smoothed visual parameters: palette per Mode, flow speed, turbulence, density, brightness, spread and breathing rate. A renderer (WebGL with a Canvas 2D fallback) draws from those parameters. The only audio-reactive input is a slow, smoothed output-level envelope; there are no EQ bars and no per-frame FFT. When paused it settles to a calm state, and with reduced-motion it becomes near-static. Rendering pauses when hidden, caps its frame rate (lower in Sleep Mode), and lowers resolution on high-DPR or slow devices so it can never cost sound quality. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Pure visual mapping function from state snapshot + time + reduced-motion to visual parameters
- [ ] Mapping tests: outputs always within bounds; each Mode yields a distinct palette and motion profile; higher movement gives faster or wider flow; reduced motion keeps motion near zero; paused settles to calm; small input changes give small output changes
- [ ] WebGL renderer with a Canvas 2D fallback; no visualisation dependency unless the dependency strategy justifies it
- [ ] Only a slow, smoothed output-level envelope is used as audio-reactive input
- [ ] Rendering pauses on visibilitychange, caps frame rate (lower cap in Sleep Mode), and scales resolution adaptively
- [ ] Respects prefers-reduced-motion
- [ ] App-root test: the visualisation surface is present and doesn't trap focus or pointer input meant for controls
- [ ] Manually verified: 30 minutes on iPhone with no audio dropouts, smooth motion and acceptable battery feel; frame-time check under load on desktop
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated
