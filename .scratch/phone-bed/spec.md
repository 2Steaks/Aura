# Spec: Coloured noise as a rendered bed on phones

Status: ready-for-agent

Decision: [ADR 0031](../../docs/adr/0031-rendered-noise-bed-for-phones.md). Plan: `~/.claude/plans/moonlit-whistling-nebula.md`.

## Problem

Coloured noise (`deep-focus.soft-noise`) breaks up on the owner's Android Chrome phone when other work loads the CPU. It is synthesised live: an endless noise AudioWorklet, six band filters, modulation, a reverb send, the master chain and the visualisation. The 8 Dec idle-layer fix (commit 5150443) cut the offline cost to 2.06 s per minute on the reduced tier, but the phone check is pending and the owner reports it still breaks up.

## Solution

On phones (the engine's `reduced` quality tier, which Battery saver selects), Coloured noise plays a **15-minute bed** rendered by AURA's own engine at the reduced tier, with the room baked in, fetched on demand and cached like the Nature recordings. The bed lives inside the `organic-noise` Layer, so levels, intensity, activity, personalisation and the listener's live **Colour** control keep working (Colour filters the bed). The full tier, desktop, and every failure path (bed not fetched, offline, load error) stay live synthesis exactly as now. The app's other Modes keep their generative no-loop guarantee; Coloured noise on phones accepts a repeat every 15 minutes (ADR 0031).

## Acceptance

- A deterministic 900 s bed (`renders/bed-deep-focus.soft-noise.wav`) rendered through the real engine at the reduced tier, trimmed after the start fade-in, with the room included and the master excluded.
- Encoded/chunked at 160 kbps, 30 s cores with 0.5 s margins, SHA-256 named; metadata `files.json`; ~18 MB; on-demand runtime cache, not precached.
- Reduced-tier Coloured noise with the bed passes the existing loudness/presence/colour-field tests; full-tier suites are unchanged; a bed-specific two-cycle repetition test (max lag covering 900 s) records the accepted repeat.
- Live Colour maps onto the bed and the A/B of the field corners is signed off; intensity and volume stay live; Scenes/movement are baked and documented.
- The reverb/delay sends are structurally zero when the bed plays (no double room); toggling Battery saver crossfades live ↔ bed.
- Offline before the first fetch falls back to live; offline after the fetch plays the bed.
- Phone test on the owner's Android Chrome: no break-up under load with the bed; owner A/B and listening log recorded.
- ADR 0031, CHANGELOG, development-status, known-limitations, roadmap and `docs/install.md` updated.

## Tickets

- 01: The pre-master render tap and the 900 s bed render (`issues/01-bed-render.md`)
- 02: Encode, chunk and ship the bed asset on demand (`issues/02-bed-asset.md`)
- 03: The engine bed source, tier gate and send bypass (`issues/03-engine-bed-source.md`)
- 04: App loader, on-demand cache and offline fallback (`issues/04-app-loader.md`)
- 05: Reduced-tier tests, A/B and the phone check (`issues/05-verify-and-ship.md`)
