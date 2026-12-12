# Known limitations

Everything AURA doesn't do, or can't yet show it does, stated plainly (QA, handoff 7). Each line says why, and what would change it.

## Platform

- **iOS may pause the sound when the screen locks or another app comes forward.** A web app can't prevent it, and AURA doesn't rely on keep-alive tricks. The app says so in Settings. The sleep timer is also kept on the wall clock, so a timer that runs out while frozen still ends the session on time.
- **The ring/silent switch** is respected by iOS before 17; from 17 AURA asks Safari to play through it (Audio Session API).
- **Safari may clear a site's data** after a period without use unless it's on the Home Screen. AURA asks the browser to keep its data after the first kept session or favourite, and recommends the Home Screen and regular exports (Privacy & data).
- **Whether iOS reports headphone changes** (`devicechange` for AirPods and the socket) is unknown until checked on a device (ADR 0016).
- **Installability is checked automatically in Chromium only.** Firefox desktop has no install; iOS installs through Add to Home Screen.
- **Playwright's WebKit is not iOS Safari**, and its mouse clicks reach no page in this environment, so the WebKit suites dispatch clicks; the real-gesture unlock in WebKit is untested.
- **No cross-device sync, ever.** Data moves only through an export file, and an import replaces rather than merges (ADR 0015).

## Unverified until a person checks

- **No human listening pass yet**: the engine isn't signed off (audio-engine ticket 11), and every Mode, transition and personalisation extreme awaits the critical-listening log (`docs/qa/manual-checklist.md`).
- **No device run yet**: iPhone Safari (tab and Home Screen), Android Chrome, desktop Safari and VoiceOver are all not run (local-first ticket 12, QA ticket 12).
- **Live CPU and battery on a phone** are unmeasured at either quality tier.
- **No long session on real hardware yet**: the hour-long memory and CPU runs on a mid-range phone and a laptop (final-refinement ticket 15) are not run. The automated performance audit covers a headless Chromium only (`docs/performance-baseline.md`).
- **The final per-Mode listening pass against the baseline** (final-refinement tickets 01 and 15) is not done, so every sound decision since the baseline is provisional, including the mono-bass crossover and the loudness trims.

## Deferred

- **Muted Layers are not pruned**: they keep running at zero gain so unmuting is seamless; cost is within budget (`docs/performance-baseline.md`).
- **Adjustments in the first moment of a session** (before it opens, a fraction of a second after play) aren't learned.
- **The developer view stays at `?dev`**, holding controls the interface doesn't (less/more taps, texture "distracting" and ban, the Seed, the quality tier).
- **Engine follow-ups from the M2 critique**: low-band crowding, loaded-run reproducibility, and transition details (audio-engine tickets 12, 14 and 15), waiting on listening. The beat-rate floor for movement is in (ticket 13); its listening pass was waived by the owner.
- **Coloured noise on phones is a rendered bed** (ADR 0031): on the reduced tier it is a 900 s bed of the same design with its room baked in, so it repeats every 15 minutes and its Scenes/movement are fixed; the Colour control filters it after the room. The full tier and desktop stay live. The phone check and listening A/B are pending.
- **Few Soundscapes so far**: one per Mode, plus Coloured noise in Deep Focus. Each further one is designed and auditioned individually, not generated.
- **Coloured noise's bright end passes Deep Focus's presence limit, by choice**: 4–4.6% in 2–5 kHz against the Mode's 3%, allowed up to 5% for this Soundscape on the owner's listening. Its colour change sits mostly in the lows and low-mids, so on laptop and phone speakers the slider is much less audible than on headphones.
- **Nature is a mix of real recordings and synthesis while the rest are signed off**: Rain, Lake (the brook recording), Leaves (a windy-forest recording), Morning (the birds), Night and Ocean play recordings; the birds won the owner's blind A/B 4 of 4 on 2026-12-09 (a real chorus, low-passed at 4 kHz, with blackbird, song thrush, robin and wren), and Night won 4 of 4 on 2026-12-11 (a summer night's insects with tawny owls; its 272 s bed is played as random stretches, so its insects recur, never on a fixed rhythm), and Ocean won 4 of 4 the same day; on 2026-12-12 the owner replaced its Pacific surf with gentle lapping waves (two takes from one North Sea shore, 193 s together, played in order, so the same waves return every 3 minutes). Fire stays synthesised by the owner's choice (2026-12-10): the recorded campfire's bed carried the recordist, so the draft was withdrawn. Wind and Thunder are synthesised too. Wind has been retuned to the owner's ear (2026-12-10): its constant bed now sits well back and the source is deliberately about 3 dB under the shared level. The rain stays as shipped: after three auditions of lighter and indoor rain (2026-12-11), the owner chose to keep it. The Mode tempers nature by level only (birdsong, thunder, the fire, leaves and the night sit back in Deep Focus and Sleep); it doesn't yet thin how often a call, a roll or a pop comes. None of the nine sources has had its phone listening check. Favourites don't keep the nature blend yet, and personalisation doesn't learn from it.
- **Saving a favourite names it automatically** (Mode and time); naming it is a rename in Favourites, a deliberate trade for saving in one tap.
