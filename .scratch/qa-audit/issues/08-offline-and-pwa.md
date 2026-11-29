# 08: Offline and PWA

**What to build:** Seam B proof that AURA is genuinely local-first. Against the production build with the service worker active: first load installs the app shell. The browser context then goes offline, the page reloads, the app shell, local fonts and assets load, and audio starts and plays. During normal use after install (playing, switching modes, rating, viewing history) the network guard records zero outbound requests. The web app manifest meets installability requirements.

Spec: `.scratch/qa-audit/spec.md` (stories 23–25; Offline verification).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** done

- [x] Offline reload loads the full app shell, fonts and assets in the engines that support service workers under Playwright
- [x] Audio starts and plays offline, confirmed via the snapshot
- [x] Zero outbound requests during a scripted normal-use session after install
- [x] Manifest and service worker meet installability criteria (checked automatically where possible)
- [x] An app update (new service worker) doesn't break a running session or lose data
- [x] Engine-specific gaps recorded for the browser support matrix
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: All three Playwright engines support service workers here. Gaps recorded in the status row. No defects found.
