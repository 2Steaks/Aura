# 06: Offline PWA tracer

**What to build:** After the first visit, AURA opens and plays with no network at all, and the production build never contacts an external origin. This is proven by an automated test against the real production build. Source: `.scratch/local-first/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** done (manual check pending)

- [x] Service worker generated at build time with `vite-plugin-pwa` (Workbox, dev-only dependency); no auto-skip-waiting
- [x] Web app manifest: name, standalone display, dark navy theme and background colour, icons including maskable and Apple touch icon
- [x] Every hashed build asset precached, including fonts, icons, AudioWorklet modules and any impulse responses/samples; outdated precaches cleaned up on activation
- [x] Playwright suite against the production preview server, runnable from the verification command (or a documented e2e command added to CLAUDE.md)
- [x] e2e: after first load, going offline and reloading boots the app and starts audio with a non-silent output check
- [x] e2e: no requests go to external origins during load and playback; every built asset appears in the precache manifest
- [x] e2e: manifest valid and Chromium installability criteria met
- [x] `vite-plugin-pwa` recorded in the dependency strategy, including the rejected hand-written service worker
- [x] Typecheck, lint, tests, e2e and build pass

## Comments

- 2026-11-29: Implemented. The e2e suite uses Node's own test runner with the `playwright` library already installed, so no `@playwright/test`. Offline sound is checked through the developer view's output readout (`?dev`), the one place the live level is shown as a number. Icons are rendered from `public/icons/icon.svg`. The service worker is registered by the app (no `workbox-window`).
