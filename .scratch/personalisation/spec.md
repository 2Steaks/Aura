# Spec: AURA Personalisation and Adaptive Intelligence (Handoff 4)

Status: ready-for-agent

Source: `plan/handoff-4.md`, governed by `instruction.md`. Builds on `.scratch/foundation/spec.md` (engine facade, offline-render harness, audio assertions) and assumes handoffs 2 (engine layers) and 3 (mode sound design and presets) are done.

## Problem Statement

AURA generates beautiful sound, but it's the same for everyone. Every Deep Focus session starts from the same designed ranges whether I always turn movement down, always skip a texture I find distracting, or keep coming back to one particular combination I love. Endel claims to adapt, but it does it in a black box and in the cloud. I want AURA to quietly learn what *I* like, entirely on my device, in a way I can understand, inspect, steer, export and wipe. And I need that learning never to make the sound worse: it mustn't push a mode outside its designed character, collapse the variation into a monotonous loop, or overreact to a single rating.

## Solution

A local, explainable personalisation engine with four parts:

- **Signals**: AURA records a small set of local events: mode selections, sessions (start, end, duration, how they ended), explicit ratings, directional feedback ("less movement", "too bright", "this texture is distracting"), manual control adjustments during playback, and favourites.
- **Preference model**: a transparent weighted-preference algorithm (no ML, no cloud, no AI API) folds those events into a **personal sound profile**. For each mode and each **preference dimension** (intensity, movement, brightness/tonal character, density, texture weights), it keeps a learned direction, an evidence count and a confidence level. Older evidence decays slowly, so tastes can change.
- **Adaptive parameter selection**: from the profile, the model derives a **preference bias** for each mode. It nudges how the engine samples its generative variation *within the ranges sound design already set for that mode*. It shifts and gently narrows distributions and reweights textures. It never goes outside the designed range, never removes all variation, and never fully silences a texture unless the user explicitly bans it.
- **Control and transparency**: I can turn learning on or off, skip learning for one session, lock a dimension, inspect every learned bias with a plain-language reason ("Less movement in Sleep, based on 5 ratings and 3 adjustments over the last 3 weeks"), undo a single bias, reset a mode or everything, and export or import my data as a versioned JSON file. Everything stays in IndexedDB on this device.

## User Stories

### Feedback and signals

1. As a listener, I want to rate the current soundscape with a quick like / dislike, so that I can tell AURA what works without interrupting my session.
2. As a listener, I want to give optional directional feedback (less/more movement, less/more intensity, darker/brighter, this texture is distracting), so that AURA learns *what* to change, not only that something was off.
3. As a listener, I want a rating to apply to what I was hearing at that moment, so that feedback is attached to the actual sound and not just the mode name.
4. As a listener, I want to favourite the current soundscape, so that I can return to a combination I love.
5. As a listener, I want a favourite to be replayable (same mode, seed and parameter state), so that it sounds recognisably like what I saved while still evolving naturally.
6. As a listener, I want my manual adjustments during playback (turning movement down, raising intensity) to count as a preference signal, so that I don't have to rate things explicitly for AURA to learn.
7. As a listener, I want a single tweak to count for less than a consistent pattern of tweaks, so that one-off changes don't reshape my profile.
8. As a listener, I want very short sessions to count only as a weak signal, so that leaving the room or a quick check doesn't read as "I hated this".
9. As a listener, I want long, completed sessions to count as a mild positive signal, so that what I actually use is quietly favoured.
10. As a listener, I want sessions ended by the sleep timer or an audio interruption not to count as negative, so that the way a session ends isn't misread.
11. As a listener, I want my mode choices recorded, so that AURA can see which modes I use and when.
12. As a listener, I want giving feedback to cause no audible jump, so that rating something never disrupts the sound.

### Preference model

13. As a listener, I want my preferences learned separately per mode, so that liking movement in Creative doesn't add movement to Sleep.
14. As a listener, I want broad tendencies (for example, I generally prefer darker timbres) to carry gently across modes, so that a new mode benefits from what AURA already knows.
15. As a listener, I want explicit feedback to outweigh implicit signals, so that what I say matters more than what AURA infers.
16. As a listener, I want each learned preference to build up gradually with evidence, so that AURA adapts progressively rather than lurching.
17. As a listener, I want older evidence to fade slowly over time, so that the profile follows my taste as it changes.
18. As a listener, I want contradictory feedback to reduce confidence rather than swing the sound back and forth, so that the soundscape stays stable while AURA is unsure.
19. As a listener, I want a texture I dislike to become steadily less likely, so that it appears less often without the mode losing its character.
20. As a listener, I want to be able to ban a texture outright, so that something I can't stand never plays.
21. As a listener, I want combinations I rate highly to be remembered as anchors, so that their characteristics are preserved and revisited.
22. As a listener, I want AURA to keep exploring a little even when it's confident, so that my sessions never collapse into one predictable sound.
23. As a listener, I want the model to behave the same way every time for the same history, so that its behaviour is predictable and explainable.

### Adaptive parameter selection

24. As a listener, I want my preferences to nudge how the sound is generated (variation ranges, texture likelihood, movement depth), so that personalisation changes the actual generation, not just the volume.
25. As a listener, I want personalisation to stay within each mode's designed character, so that Sleep is still Sleep and Deep Focus is still Deep Focus however much I've rated.
26. As a listener, I want a cap on how far personalisation can shift any dimension, so that no amount of feedback produces a harsh, static or broken soundscape.
27. As a listener, I want bias changes to be applied with the engine's slow, smoothed transitions, so that adaptation is inaudible as an event.
28. As a listener, I want a brand-new profile to sound exactly like the designed default, so that personalisation only ever adds to the sound design.
29. As a listener, I want personalisation to apply when a session starts and evolve only slowly during it, so that my current listening isn't reshaped under me.

### Session history

30. As a listener, I want a history of my sessions (date, mode, duration, how it ended, ratings given), so that I can see how I've used AURA.
31. As a listener, I want to delete an individual session from history, so that I control what's kept.
32. As a listener, I want deleting a session to remove its influence on my profile, so that history and profile stay consistent.
33. As a listener, I want sessions to be recorded safely even if the tab closes unexpectedly, so that history isn't silently lost.

### Personal sound profile and transparency

34. As a listener, I want to see my personal sound profile per mode, so that I understand what AURA has learned.
35. As a listener, I want each learned preference explained in plain language with the evidence behind it, so that nothing is a black box.
36. As a listener, I want to see how confident AURA is in each preference, so that I can tell an emerging tendency from an established one.
37. As a listener, I want to undo a single learned preference, so that I can correct a wrong inference without resetting everything.
38. As a listener, I want to lock a dimension at its current value, so that AURA stops adjusting something I'm happy with.
39. As a listener, I want my favourites listed with their mode and when I saved them, so that I can find and play them again.

### Explicit controls over learning

40. As a listener, I want a global switch to pause all learning, so that AURA stops adapting while still playing my existing profile.
41. As a listener, I want a separate switch to stop personalisation from affecting the sound, so that I can hear the pure designed default whenever I like.
42. As a listener, I want to mark the current session "don't learn from this", so that a one-off context (a guest, an unusual day) doesn't skew my profile.
43. As a listener, I want to reset one mode's learning, so that I can start fresh in Sleep without losing my Focus profile.
44. As a listener, I want to reset everything (profile, history, feedback, favourites) with a clear confirmation, so that I can wipe my data completely.
45. As a listener, I want reset to be immediate and complete, so that nothing lingers in storage afterwards.

### Data ownership, export and import

46. As a listener, I want all personal data stored only on this device, so that my listening habits are never profiled in the cloud.
47. As a listener, I want to export all my data as a single readable JSON file, so that I can inspect it, back it up or move it to another device myself.
48. As a listener, I want the export to include a schema version and export date, so that future versions of AURA can still read it.
49. As a listener, I want to import an exported file to restore or transfer my profile, so that I can move between devices without any sync service.
50. As a listener, I want invalid, corrupted or future-version files rejected with a clear message and no change to my data, so that a bad import can't damage my profile.
51. As a listener, I want import to replace my current data only after I confirm, so that I don't overwrite my profile by accident.
52. As a listener, I want AURA to be honest that data doesn't sync between devices, so that I'm not misled.
53. As a listener, I want AURA never to describe personalisation as improving focus, sleep or wellbeing, so that the product makes no false scientific claims.

### Developer-facing

54. As a developer, I want the personalisation engine to have no dependency on React, the DOM or Web Audio, so that it's fast and deterministic to test.
55. As a developer, I want the personalisation engine to accept an injected clock and store, so that decay, sessions and persistence are testable.
56. As a developer, I want signal weights, decay half-life, confidence curve, shift caps and exploration floor defined as named, documented constants, so that tuning is deliberate and visible.
57. As a developer, I want the engine to receive personalisation only as a typed preference bias through its facade, so that the engine never knows about ratings, sessions or storage.
58. As a developer, I want sound design to declare each mode's preference dimensions and how a bias maps onto its variation ranges, so that each mode decides how it can safely be personalised.
59. As a developer, I want the profile derived deterministically from the stored event log, so that undo, deletion and import are all exact and explainable.

## Implementation Decisions

- **New module: personalisation** (no React, DOM or Web Audio imports). It's a deep module with a small facade, created with an injected store and clock. Its facade covers:
  - *recording signals*: mode selected, session started, session ended (with end reason), rating, directional feedback, control adjustment, favourite added or removed
  - *queries*: the current preference bias for a mode, the profile view (per mode and dimension: direction, confidence, evidence summary, plain-language explanation), session history, favourites
  - *controls*: learning on/off, personalisation applied on/off, don't-learn-this-session, lock dimension, undo bias, delete session, reset mode, reset all
  - *data*: export and import
- **Event-sourced profile**: stored events are the source of truth. The personal sound profile is a pure, deterministic fold over the event log at a given time, so decay depends on the clock. Undoing a bias stores an override event. Deleting a session removes that session's events. Reset deletes data. The model may cache a derived snapshot for speed, but it must always be recomputable from the log. History-log growth is bounded (see Further Notes).
- **Preference dimensions**: a fixed, typed vocabulary shared with sound design: *intensity*, *movement*, *brightness* (tonal character), *density*, plus *texture weights*, one per texture in the mode's texture selection. Continuous dimensions are learned as a normalised direction in [-1, 1]. Textures are learned as a weight multiplier.
- **Weighted-preference algorithm** (explainable, no ML):
  - Each event contributes a signed, weighted vote to the dimensions it touches. Directional feedback and control adjustments vote on their own dimension. A like/dislike votes along the dimensions of the soundscape fingerprint captured at rating time, relative to the mode's default.
  - Relative signal strength, strongest first: explicit directional feedback ≥ ban; control adjustment; like/dislike; favourite; completed long session; very short session (weak). Sessions ended by the sleep timer, an interruption or the system carry no negative weight.
  - Votes decay exponentially with a documented half-life measured in wall-clock time.
  - Confidence comes from decayed evidence volume and agreement. Contradictory votes reduce confidence rather than flipping direction.
  - Per-mode learning is primary. A cross-mode global profile contributes at reduced weight, used most when a mode has little evidence of its own.
  - Final bias per dimension = learned direction × confidence × per-dimension cap. A new profile therefore gives a zero bias, which is exactly the designed default.
- **Preference bias (engine contract)**: a typed, serialisable value per mode. It holds a bounded offset per continuous dimension, a bounded narrowing factor (with a floor, so variation never collapses), texture weight multipliers bounded to a floor and ceiling (zero only for an explicit ban), and an optional set of anchors (fingerprints of highly rated soundscapes) that the generator may drift towards occasionally.
- **Engine facade change**: one new method that applies a preference bias, alongside set mode. The engine passes the bias to the active mode's sound-design definition, which maps it onto its own variation ranges. The engine clamps everything to the mode's designed ranges and applies changes through the existing slow, smoothed ramps. Favourites replay through the facade using the stored mode, seed and parameter state. These are the only facade additions.
- **Sound design contract addition**: each mode definition from handoff 3 declares how each preference dimension maps onto its parameters and variation ranges, the maximum shift it allows per dimension, and which textures are eligible. Modes own their personalisation limits. Sleep, for example, can cap how far movement and brightness are allowed to rise.
- **Soundscape fingerprint**: a compact snapshot of the audible state at a moment in time: mode, seed, the normalised position of each preference dimension, and the active textures with their levels. The engine's read-only state snapshot provides it. Ratings, favourites and anchors store fingerprints, not internal nodes.
- **When bias applies**: it's computed and applied at session start. During a session, it's re-applied at most occasionally and only through slow transitions. Learning from in-session feedback updates the profile at once, but its audible effect follows the slow-transition rule.
- **Exploration floor**: the model always leaves a documented minimum share of the designed variation range open, and anchors are visited only occasionally. Variety is preserved, consistent with the engine's rule that it never loops audibly.
- **Storage**: a store port with a small interface (append events, query events, delete by session, delete all, read/write settings). It has an IndexedDB adapter for real use and testing (real IndexedDB in Vitest browser mode). Stores: events, sessions, favourites and personalisation settings. The learning toggles count as personalisation data, so they go in IndexedDB, not localStorage. Session records are written at start and updated at end, so a crash leaves a session marked "ended unexpectedly" rather than losing it. Handoff 6 builds on this adapter (migrations, presets, the storage explanation UI) rather than replacing it.
- **Export/import format**: one JSON document holding the schema version, export timestamp, app version, settings, events, sessions and favourites. The derived profile is included only for readability and is ignored on import, which recomputes it. Import validates the schema and version. It rejects anything malformed or newer than supported without touching existing data. It replaces existing data atomically only after the user confirms. Merging is not supported.
- **Minimal UI for this phase**: functional and unstyled, inside the existing shell: like/dislike, directional feedback, favourite, a profile view with explanations and per-bias undo/lock, the learning toggles, don't-learn-this-session, session history with delete, reset mode, reset all, export and import. Handoff 5 designs the real screens on top of the same facade.
- **Copy rule**: explanations and UI text describe sound characteristics only ("less movement", "darker"). They never make claims about focus, sleep quality, mood or wellbeing.
- **Glossary and ADRs**: add *preference dimension*, *preference bias*, *personal sound profile*, *soundscape fingerprint*, *anchor*, *signal* and *exploration floor* to `GLOSSARY.md`. Record ADRs for two decisions: the event-sourced, explainable weighted model instead of ML, and personalisation being bounded to each mode's designed ranges.

## Testing Decisions

- **Two seams, agreed with the owner**:
  1. **The personalisation facade.** Tests create it with a fixed clock and the IndexedDB store, which is cleared between tests. They record event sequences, advance the clock, and assert only on public outputs: the preference bias, the profile view and explanations, history, favourites, and export/import/reset results. Tests never inspect internal votes or caches.
  2. **The engine facade** (existing). Tests render offline with a fixed seed and assert on audio using the shared audio assertions library.
- **What a good test looks like**: it states observable behaviour, for example "after five low-movement ratings in Sleep, Sleep's movement bias is negative and Focus's is unchanged", or "with the maximum low-movement bias, measured modulation variance is lower than default and the render still passes peak, click and harshness checks". It's deterministic, with a fixed clock and seed, and independent of how the model is implemented internally.
- **Personalisation facade tests cover**:
  - zero bias for a new profile
  - gradual build-up with repeated evidence
  - single events stay below a meaningful shift
  - per-mode isolation and reduced global carry-over
  - explicit feedback outweighing implicit signals
  - contradictory evidence lowering confidence
  - decay over simulated weeks
  - neutral sessions for each end reason
  - disliked textures declining but staying above the floor, and bans reaching zero
  - liked combinations producing anchors
  - the exploration floor never being breached
  - caps never exceeded under adversarial floods of events
  - learning off: no profile change, existing bias still served
  - personalisation applied off: zero bias served
  - don't-learn-this-session, lock, undo
  - deleting a session removes its influence
  - reset mode and reset all, then storage confirmed empty
  - export→import round trip gives an identical profile and bias
  - malformed, truncated or future-version imports rejected with data unchanged
  - a crash mid-session leaving a recoverable session record
  - determinism: the same log and clock give the same output
  - explanation text containing no scientific or wellbeing claims
- **Engine facade tests cover**:
  - zero bias renders sample-identically to no bias (same seed)
  - each continuous dimension's bias moves its measured audio correlate in the expected direction (movement → modulation variance, brightness → spectral balance, intensity → RMS within safe bounds, density → event or onset rate where applicable)
  - texture weights change texture occurrence over a long render
  - extreme biases in every mode stay within designed ranges and pass peak, click, NaN and harshness assertions
  - applying a bias mid-render produces no discontinuity
  - a favourite replays to a matching fingerprint
- **Not tested at a seam**: the minimal personalisation UI. It's checked by hand in the browser, and the UI test seam is handoff 5's job. Weight tuning is judged by critical listening over real multi-day use, and notes go in the development-status document.
- **Prior art**: the foundation's engine-facade offline-render tests and shared audio assertions library. The personalisation facade tests set the pattern for pure-module tests in this repo.

## Out of Scope

- Designed UI for preferences, history, favourites, privacy and settings screens: handoff 5. This phase ships only a minimal functional UI.
- IndexedDB schema migrations framework, presets storage, the PWA and offline shell, and the storage-explanation and cross-device-limitations screens: handoff 6. The personalisation store adapter built here is carried forward.
- Machine learning, cloud profiling, any network calls or AI APIs, and cross-device sync.
- Merging imported data with existing data. Import replaces after confirmation.
- Time-of-day or context-aware suggestions (for example, proposing Sleep in the evening). They could be a later refinement on the same event log.
- Recommending or auto-switching modes. Personalisation shapes sound within a chosen mode and never chooses the mode.
- Any claim, metric or UI suggesting effects on concentration, sleep or wellbeing.

## Further Notes

- **Quality guardrail (from `instruction.md`)**: personalisation is a refinement layer on top of designed sound, not a second sound designer. If tuning shows a bias making any mode sound worse, tighten that mode's caps rather than trusting the model. Four exceptional modes matter more than maximum adaptability.
- **Challenge to the brief**: the brief's example "if a combination receives positive feedback, preserve its characteristics" taken literally would push towards replaying one liked state, which works against continuous, non-repeating evolution. Anchors that are visited only occasionally, plus the exploration floor, are the deliberate compromise.
- **Signal ambiguity**: session duration is a noisy signal (a forgotten tab, a phone call), so it's deliberately the weakest input. Explicit directional feedback is cheap for the user and highly informative, so the minimal UI should make it a single tap.
- **Log growth**: the event log grows slowly (dozens of events a week). Bound it with a documented retention policy: compact events older than the point where decay makes them negligible into a summary that keeps per-dimension evidence. Defer compaction until the log reaches a documented size. Until then, recomputing from the full log is cheap.
- Initial constant values (weights, half-life, caps, floor) are starting points to tune by listening, and are recorded with their reasoning in the parameter documentation.
- The repo isn't a git repository yet; see the foundation spec's note.
