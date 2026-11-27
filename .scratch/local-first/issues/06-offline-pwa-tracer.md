# 06: Offline PWA tracer

**What to build:** After the first visit, AURA opens and plays with no network at all, and the production build never contacts an external origin. This is proven by an automated test against the real production build. Source: `.scratch/local-first/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Service worker generated at build time with `vite-plugin-pwa` (Workbox, dev-only dependency); no auto-skip-waiting
- [ ] Web app manifest: name, standalone display, dark navy theme and background colour, icons including maskable and Apple touch icon
- [ ] Every hashed build asset precached, including fonts, icons, AudioWorklet modules and any impulse responses/samples; outdated precaches cleaned up on activation
- [ ] Playwright suite against the production preview server, runnable from the verification command (or a documented e2e command added to CLAUDE.md)
- [ ] e2e: after first load, going offline and reloading boots the app and starts audio with a non-silent output check
- [ ] e2e: no requests go to external origins during load and playback; every built asset appears in the precache manifest
- [ ] e2e: manifest valid and Chromium installability criteria met
- [ ] `vite-plugin-pwa` recorded in the dependency strategy, including the rejected hand-written service worker
- [ ] Typecheck, lint, tests, e2e and build pass
