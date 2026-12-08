# AURA roadmap

Each handoff in `plan/` becomes one milestone. Milestones are done in order. A milestone is **done** only when every exit criterion is met *and verified*: an automated test, a recorded measurement or a noted listening pass. "The UI exists" never counts as evidence. Progress against these criteria is tracked in [development-status.md](./development-status.md).

Everything here follows `instruction.md`: four exceptional sound environments matter more than breadth. If a milestone's audio isn't good enough, the next milestone waits.

Some exit criteria apply to every milestone and aren't repeated below:

- The [development checklist](./development-checklist.md) passes in full, including the listening pass for any audio change.
- The changelog and development-status document are updated, including known limitations.
- No scientific or cognitive-benefit claims appear anywhere.

---

## M1: Foundation (handoff 1)

**Goal:** A small but real base: written architecture, a scaffold that verifies with one command, a facade over a genuine signal path, and an offline harness that checks audio automatically.

**Tickets:** `.scratch/foundation/issues/01`–`06`.

**Exit criteria**
- Architecture, roadmap, dependency strategy, checklist, changelog, status document, glossary and foundational ADRs exist (ticket 01).
- One command runs typecheck, lint, tests and production build; a single-test command is documented in CLAUDE.md (ticket 02).
- The offline render harness runs in real Chromium and drives the facade (ticket 02).
- The audio assertion library is proven against synthetic defects: click, clipping, silence gap, NaN, harsh highs (ticket 03).
- Tests prove: fade-in without discontinuity, fade-out to true silence, peak under the ceiling at maximum drive, idempotent dispose (ticket 04).
- Tests prove: a 0→1 parameter jump causes no discontinuity, out-of-range values are clamped, the same seed gives an identical render (ticket 05).
- One genuine layer passes a ≥30 s render with no clicks, no harsh highs and no excess sub, shows measurable slow variation, and has a listening pass recorded (ticket 06).
- The app shell starts and stops it live after a tap, including on iOS Safari's first tap.

## M2: Audio engine (handoff 2)

**Goal:** The full generative engine. Every layer, the modulation system and the effects, all within the performance budget.

**Exit criteria**
- Layers implemented on the layer contract: atmospheric foundation, harmonic pad, deep drone/sub-bass, organic noise, environmental texture, plus the modulation and movement system. No change to existing facade methods.
- Shared reverb send (one convolver) and delay; stereo movement that survives a mono sum (tested: the mono-summed render shows no large level loss).
- Every layer is independently adjustable through the facade, and each one has tests for level isolation, smoothing and clamping.
- Long-render tests (≥ 5 min, fixed seed) pass peak, click, NaN, silence and spectral-balance assertions with all layers active.
- An audible-loop check: the long render shows no exact or near-exact repetition of its level/spectral envelope at any period the test can detect.
- Audio-thread load measured on desktop Chrome and a real mid-range phone and recorded against the [performance budget](./architecture.md#11-performance-budget); node and voice counts within budget.
- Parameter documentation (id, unit, range, default, what it sounds like) exists for every parameter.
- Listening pass of at least 30 minutes, on headphones and on a phone speaker, recorded with findings addressed.

## M3: Sound design (handoff 3)

**Goal:** Four genuinely different environments (Deep Focus, Creative, Relax, Sleep) built from a coherent AURA sound language.

**Exit criteria**
- Each mode is defined as data (harmonic vocabulary, frequency profile, modulation character, texture selection, movement, variation ranges), and the definitions differ in more than level and pitch.
- Mode changes crossfade over a long, designed transition with no discontinuity (tested).
- Spectral-balance assertions per mode encode its intended frequency profile. For example, Sleep has the least high-frequency energy and the least movement, which is measurable, not just asserted in prose.
- Presets that evolve over time, persistable as plain data.
- Sleep: optional fade-out and sleep timer; tested to reach true silence at the set time.
- A blind listening check: the owner can identify each mode from a 30 s excerpt.
- Listening pass of each mode for at least 30 minutes, with fatigue and distraction noted.

## M4: Personalisation (handoff 4)

**Goal:** A local, explainable preference model that gradually nudges generation towards what the listener likes.

**Exit criteria**
- A weighted-preference model as pure functions, with unit tests covering every example in the brief (consistently rated low-movement → movement drifts lower; disliked texture → its likelihood drops; liked combination → its characteristics are kept).
- Every adjustment can be explained: the profile view shows which inputs produced which bias.
- Learning is bounded: a bias can't push any parameter outside its safe range or collapse variety to nothing (tested).
- Explicit controls: pause learning, reset the profile, inspect it, export it.
- No network calls (verified by test or audit).

## M5: UI and product experience (handoff 5)

**Goal:** A calm, premium interface that serves the sound rather than competing with it.

**Exit criteria**
- Main screen: branding, current environment, generative visualisation, play/pause, session timer, mode selector, intensity, texture, movement, master volume.
- Secondary screens: soundscape explorer, preferences, session history, favourites, advanced sound design (desktop), settings, privacy and data.
- The visualisation is driven by audio parameters, isn't EQ bars, pauses when hidden, and respects reduced motion.
- Usable one-handed on an iPhone-sized screen; desktop exposes deeper controls without crowding the main view.
- Self-hosted fonts and assets only (verified: no external requests in the network panel).
- Interacting with the UI during playback causes no audible artefacts (verified by listening while scrubbing every control).

## M6: Local-first, PWA and audio lifecycle (handoff 6)

**Goal:** AURA works offline, keeps data on the device, and behaves well when the browser or OS interrupts audio.

**Exit criteria**
- IndexedDB repositories for preferences, presets, session history, feedback and the profile, with schema versioning and a tested migration path.
- Versioned JSON export and import of the profile; reset; a clear storage explanation that states there is no cross-device sync.
- Installable PWA; the app shell and all assets are cached; works offline after first load (verified with the network disabled).
- Lifecycle: autoplay unlock, suspension, resume after interruption, device change, backgrounding. Each one verified on iOS Safari and desktop Chromium, with results recorded.
- Background and screen-locked playback investigated on real iOS hardware. What was verified is documented, and nothing beyond that is promised.

## M7: Integration and QA (handoff 7)

**Goal:** An honest audit of everything built so far.

**Exit criteria**
- Every functional item in handoff 7 checked and recorded as pass, fail or limitation.
- Audio audit: clipping, abrupt transitions, resonant peaks, excessive bass, noise quality, stereo/mono compatibility, lifecycle, CPU and memory (a long session with no growth in heap or node count).
- Browser matrix: iOS Safari, Android Chrome, desktop Chrome, desktop Safari, Firefox. Listening and functional results recorded per browser.
- Accessibility: keyboard operation, labels, contrast, reduced motion, accessible audio controls.
- Every known limitation documented in the development-status document.

## M8: Final refinement (handoff 8)

**Goal:** A coherent personal audio instrument I would choose over a paid alternative.

**Exit criteria**
- A critical listening pass of every mode leads to concrete refinements in harmony, balance, texture, space, transitions, variation and loudness, each one logged.
- Anything repetitive, artificial or distracting is removed rather than kept for feature count.
- Production build, PWA install, offline support, data locality and target-browser audio all confirmed.
- Deliverables: installation instructions, architecture and audio-engine documentation, user guide, known limitations, future roadmap.
- The owner has used AURA as their daily ambient source for at least a week and recorded the verdict.

---

## After M8: future roadmap

Ordered by what each item would do for the listening experience, not by size. The first two items are the remaining exit criteria of M8 itself. They need a person, and nothing below them should start until they're done, because their findings may reorder everything else.

1. **The critical listening pass, and acting on it.** Every Mode for at least ten minutes on headphones, laptop speakers and a phone speaker, against the baseline renders (`npm run audition`, the checklist in `docs/qa/manual-checklist.md`). The measurements already point at likely work: the low band (60–250 Hz) holds 70–89% of the energy in every Mode, Creative's low-mid reaches 53%, and the mono-bass crossover and loudness trims were set by measurement alone. Whatever listening finds outranks everything below.
2. **Real-device verification** (final-refinement ticket 15): iPhone Safari in a tab and from the Home Screen, Android Chrome, desktop Safari and Firefox, VoiceOver, and an hour-long session on a phone and a laptop. Whether iOS reports headphone changes, and what the lock screen really does, decides whether the device-change and lock-screen handling need more work.
3. **Engine follow-ups that are audible** (audio-engine tickets 12, 14 and 15): low-band crowding, transition details, and reproducibility under load. Each is small; together they're the difference between good and seamless. (Movement's beat-rate floor is in, ticket 13: low settings can no longer swell for minutes or phase-lock louder; its listening pass was waived by the owner.)
4. **A second and third Soundscape per Mode**, each designed and auditioned as carefully as the flagship rather than generated from it. This is what makes Preview and favourites worth having, and it's the most direct way to add variety without adding Modes. More Modes are not planned: four exceptional ones are the point.
5. **The Sleep night arc**: a Sleep that keeps evolving slowly for hours without a timer (darker, sparser, quieter by stages) for listeners who leave it on all night, with the same no-loop and level guarantees.
6. **Pruning muted Layers** to save battery on phones, if the device runs show it matters (today they run at zero gain so unmuting is seamless; cost is within budget).
7. **Personalisation the listener can steer more directly**: a per-Mode "more like this / less like this" on specific qualities, shown in Your sound with its effect, still explainable and still bounded by each Mode's design.
8. **Rendering a session to a file** (the engine already renders offline): for listening away from the device, with the same loudness and safety as live playback.

Not planned, by design: cross-device sync or any server, machine learning, accounts, and claims about focus, sleep or health.
