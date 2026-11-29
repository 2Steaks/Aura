# Manual device and listening checklist

For what automation can't reach honestly (QA, handoff 7, ticket 12). Rerun it in handoff 8 and after any change to audio, the lifecycle or the PWA. Record each run in `docs/qa/audit-report.md` (device, OS and browser versions, who ran it, the result and any issue raised). Mark anything not done as **not run**, never as passed.

## iPhone, Safari (in a tab) and installed to the Home Screen

1. First tap on Play makes sound, with the ring/silent switch off and then on.
2. Reach: play, the Modes, Sound controls and the Menu with one thumb; nothing clipped by the notch, the Dynamic Island, the home indicator or the toolbars; sheets swipe down to close.
3. A phone call (or Siri) mid-session: AURA shows "Tap play to carry on"; the tap fades back in, no full-level jump.
4. Lock the screen while playing: note what happens; the lock-screen controls show the Soundscape and Mode, and pause and play work.
5. Switch to another app and back: the state shown matches what's heard.
6. AirPods connect and disconnect; wired headphones if available: AURA pauses with "Your headphones or speakers changed" (or keeps playing with that setting). Note whether it reacts at all.
7. A 15-minute Sleep timer with the screen locked: the sound winds down and stops; History shows about 15 minutes.
8. Airplane mode after a first visit: AURA opens and plays.
9. Add to Home Screen; open it; the Menu's install hint is gone.
10. Export through the share sheet (Save to Files); import that file; Reset what AURA learned; Delete all my data.
11. An update offered while paused, never while playing.
12. 30 minutes with the visualisation on: smooth motion, no dropouts, acceptable warmth and battery.
13. VoiceOver: every control named, sliders read as percentages, "Playing Relax" announced on change, sheets reachable and closable.

## Android, Chrome

Items 1, 3–8, 10–12 above; install from Settings (Install AURA).

## Desktop Chrome, Safari and Firefox

1. Play, pause, every Mode, every control dragged end to end (listen for steps).
2. Space and 1–4; Tab through everything with a visible focus ring.
3. The Sound design panel beside the view; Return to Mode defaults.
4. Offline after a first visit; install (Chrome).
5. VoiceOver on macOS Safari: as item 13 above.

## Critical listening, on headphones, laptop speakers and a phone speaker

1. Each Mode for at least ten minutes: character, no harshness or boom, nothing that pulls attention.
2. Every transition: `npm run test:renders`, then `renders/matrix-*.wav` and `renders/transition-*.wav`.
3. The reference renders (`renders/reference-*`) and the tier pair (`renders/full-tier-*`, `renders/reduced-tier-*`).
4. The personalisation extremes (`renders/preference-*`).
5. Note subjective findings for handoff 8 separately from defects.
