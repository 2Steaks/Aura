# AURA technical architecture

Status: as shipped after final refinement (handoff 8), 2026-11-29. Written at the foundation as the design every later phase builds on, and updated as each phase attached; the "As implemented" notes record what changed from the original design and why. If something here turns out to be wrong, change this document and record why in an ADR. Don't route around it quietly.

For the engine in one place see [audio-engine.md](./audio-engine.md); for the app's composition and lifecycle, section 14.

Related: [audio engine](./audio-engine.md), [roadmap](./roadmap.md), [dependency strategy](./dependency-strategy.md), [development checklist](./development-checklist.md), [development status](./development-status.md), [glossary](../GLOSSARY.md), [ADRs](./adr/).

---

## 1. What this architecture optimises for

AURA succeeds or fails on what comes out of the speakers. The architecture is built around that, in this order:

1. **The signal path is never compromised by the interface.** The audio engine is a self-contained module with no React or DOM dependency. A UI bug, a slow render or a state-management mistake must never cause a click, a level jump or a stall in the audio.
2. **Audio quality is checked by machines as well as by ears.** Every behaviour that can be heard (fades, smoothing, clipping protection, spectral balance, absence of loops) is also expressed as an assertion on rendered samples. Listening catches what assertions can't. Assertions catch regressions nobody was listening for.
3. **The structure absorbs the later phases without rework.** Handoffs 2–8 add layers, modes, personalisation, storage, a real UI and offline support. Each one attaches at a known seam (section 9) and doesn't reshape what is already there.
4. **Few dependencies, all of them justified.** Fewer moving parts means fewer surprises in the audio thread, a smaller offline bundle, and less code to trust. See the [dependency strategy](./dependency-strategy.md).

Not optimised for: feature count, speed of first demo, or framework fashion.

---

## 2. Module boundaries

AURA has five modules plus a composition root. Dependencies point one way only.

```
                    ┌──────────────────────────────┐
                    │ Composition root (src/app/)  │  creates AudioContext on gesture,
                    │                              │  wires modules together
                    └──────┬───────────────┬───────┘
                           │               │
                  ┌────────▼──────┐  ┌─────▼──────────┐
                  │      UI       │  │    Storage     │  IndexedDB repositories
                  │   (React)     │  │  (handoff 6)   │
                  └──┬─────────┬──┘  └─────┬──────────┘
                     │         │           │ persists
          facade only│         │           ▼
                     │   ┌─────▼───────────────────┐
                     │   │    Personalisation      │  pure, explainable model
                     │   │      (handoff 4)        │
                     │   └─────┬───────────────────┘
                     │         │ produces facade calls / parameter values
                ┌────▼─────────▼─────┐      ┌───────────────────────┐
                │   Engine facade    │◄─────│     Sound design      │
                │ (audio engine API) │types │  modes, presets as    │
                │  no React, no DOM  │      │  data (handoff 3)     │
                └────────────────────┘      └───────────────────────┘
```

| Module | Owns | May import | Must never import |
| --- | --- | --- | --- |
| **Audio engine** (`src/engine/`) | Facade, context lifecycle, master bus, layer contract and layers, parameter definitions and smoothing, random source, control clock, AudioWorklet processors | Web Audio types only | React, react-dom, `document`, `window` (beyond what Web Audio itself requires), any other AURA module |
| **Sound design** (`src/engine/modes/`, as shipped) | Mode definitions, Presets, Scenes, harmonic vocabularies, variation ranges, loudness trims and acceptance profiles, all expressed as typed data | Engine *types* | Engine internals, React, storage |
| **Personalisation** (`src/personalisation/`) | Weighted-preference model, explanation of why a value was chosen, profile derivation | Engine and sound-design *types* | Web Audio, React, IndexedDB |
| **Storage** (as shipped: the Local Store in `src/personalisation/store.ts`, the app's services in `src/app/storage.ts` and `src/app/settings.ts`) | IndexedDB schema, migrations, repositories, export/import format | Personalisation and sound-design *types* | Engine, React |
| **UI / app shell** (`src/app/`) | React components, the Audio Lifecycle controller (`engine-host.ts`), visualisation | Engine facade, personalisation, storage | Engine internals (nodes, layers, worklets) |

**Where the plan changed.** Sound design ended up as data inside the engine package (`src/engine/modes/`) rather than a sibling module: the Mode definitions are validated against engine-owned bounds and the Scenes are interpreted by the engine's conductor, so keeping them beside the types they must satisfy made the boundary simpler, not looser. They are still pure data; no Mode is a special case in engine code. Storage split along its consumers: the personalisation package owns its IndexedDB store (one database, versioned migrations, ADR 0014), and the app owns the services around it (settings, status, persistence requests). Neither the engine nor the sound-design data knows storage exists.

**Why the engine depends on nothing.** The engine is the part that must run unchanged in three places: live in the browser, in offline renders inside tests, and (possibly, later) offline to render a WAV export. Anything it imports comes along to all three. React in particular brings a scheduling model (renders, effects, strict-mode double invocation) that is the wrong clock for audio. Keeping the engine import-free is what makes the offline test harness possible at all. See [ADR 0001](./adr/0001-engine-ui-separation.md).

**How the boundary is enforced.** TypeScript can't enforce it on its own, because Web Audio types live in the DOM lib, so the engine can't simply be compiled without `lib: ["dom"]`. The rule is enforced in `eslint.config.js` on `src/engine/**` (tests excluded). `no-restricted-imports` forbids `react` and `react-dom`, and `no-restricted-globals` forbids `window`, `document`, `navigator`, `AudioContext` and `OfflineAudioContext`. That last part means the engine physically can't construct its own context ([ADR 0002](./adr/0002-injected-audio-context.md)). The same rule forbids relative imports that leave `src/engine/` (one config block per directory depth, since the number of `../` segments differs). In the other direction, files outside the engine may import only `src/engine/index.ts`, a pure re-export of `createEngine` and the public types, plus the one named `src/engine/asset-manifests.ts` seam for the recorded-asset manifests the loaders read; the facade itself is implemented in `src/engine/engine.ts`. Engine tests are exempt from both rules: they import the shared test support in `src/testing/`, and the master-bus tests use the test-only `createEngineWithDrive` from `engine.ts`, which `index.ts` deliberately doesn't re-export.

**Why sound design is data, not code.** Each mode needs its own harmonic vocabulary, frequency profile, modulation and variation ranges. If those are expressed as typed configuration that the engine interprets, three things follow. Personalisation can bias a mode by adjusting numbers rather than rewriting behaviour. Storage can persist a preset as plain JSON. And the engine's generative machinery is shared and tested once rather than four times. The cost is that the engine's configuration schema must be expressive enough for genuinely different modes. If handoff 3 finds a mode that can't be expressed as data (for example, Sleep wants a structurally different layer graph), the answer is to extend the schema with a declared layer selection, not to let sound design reach into the engine.

---

## 3. Directory layout

As shipped. Each phase added its directories when it needed them.

```
/
├── CHANGELOG.md · CLAUDE.md · GLOSSARY.md · instruction.md · index.html · package.json
├── vite.config.ts               build, PWA (vite-plugin-pwa), Vitest browser-mode config
├── eslint.config.js             lint, including the engine-boundary rules (section 2)
├── docs/                        this document, audio-engine, install, user guide, references,
│   ├── adr/                     modes/, qa/, roadmap, status, limitations; ADRs; agent config
│   └── …
├── e2e/                         end-to-end suites (Node test runner + Playwright: Chromium,
│                                Firefox, WebKit) against a production build; audit/ for long runs
├── plan/                        handoff briefs 1–8
├── public/                      icons, manifest assets
└── src/
    ├── main.tsx                 entry: production services, then <App>
    ├── engine/                  NO React, NO DOM, no imports from outside src/engine/
    │   ├── index.ts             public surface (pure re-exports)
    │   ├── asset-manifests.ts   the loaders' one seam for recorded assets
    │   ├── engine.ts            the facade (+ test-only createEngineWithDrive)
    │   ├── master-bus.ts        trim → high-pass → guardrail → tilt → mono bass → limiter →
    │   │                        backstop → volume → gate; meter tap
    │   ├── fade-envelope.ts · mix.ts · audio-clock.ts · quality.ts · range.ts
    │   ├── layers/              contract, registry, Bloom, one file per Layer
    │   ├── params/              Parameter definitions, clamping, smoothing, level taper
    │   ├── macros/              listening macros → Layer/Parameter targets
    │   ├── modulation/          the shared modulation bank
    │   ├── clock/               control clock (audio-clock driven; offline via suspend)
    │   ├── director/            chord and texture-event decisions
    │   ├── conductor/           Scenes over time (ADR 0011)
    │   ├── harmony/             the harmonic centre
    │   ├── noise/               noise sources and AudioWorklet processors (ADR 0008)
    │   ├── space/               reverb (procedural IR) and delays (ADR 0006)
    │   ├── sleep/               sleep timer and wind-down
    │   ├── soundscape/          Soundscape schema, validation, neutral default (ADR 0005)
    │   ├── modes/               sound design as data: catalogue, Mode definitions, loudness,
    │   │                        acceptance profiles
    │   ├── random/              seeded PRNG, labelled sub-streams, controlled randomness
    │   └── *.test.ts            offline-render tests through the facade
    ├── personalisation/         the explainable preference model, events, sessions, favourites,
    │                            profile, export/import (transfer.ts), the Local Store (store.ts)
    ├── app/                     React UI and composition root
    │   ├── App.tsx · services.ts · production.ts      composition root and its services
    │   ├── engine-host.ts · liveEngine.ts             Audio Lifecycle controller (section 14)
    │   ├── personalisation-host.ts · settings.ts · storage.ts · pwa.ts · platform-signals.ts
    │   ├── listening/ explorer/ favourites/ history/ profile/ privacy/ settings-screen/
    │   │   advanced/ menu/ overlays/ components/ visualisation/ styles/
    │   └── testing/             app test seams: test services, render-app
    ├── audition/                audition renders for critical listening (npm run audition)
    └── testing/                 render harness, audio assertions, WAV writer
```

Tests sit next to the code they cover (`*.test.ts`). The render harness and audio assertions live in `src/testing/` because every module's tests use them, and they must never end up in the production bundle (nothing outside tests imports them).

---

## 4. The engine facade

The facade is a deep module: a small interface over a lot of behaviour. The UI, personalisation and every test talk to it and to nothing else inside the engine. Its job is to make unsafe audio impossible to request: every value is clamped, every change is ramped, every start and stop is faded.

### 4.1 Interface

As shipped (`src/engine/engine.ts`; each method's contract is documented there).

```ts
interface EngineOptions {
  context: BaseAudioContext;                       // injected, never created (ADR 0002)
  random?: RandomSource;                           // seeded; default from crypto.getRandomValues
  soundscapes?: Partial<Record<ModeId, SoundscapeInput>>;  // validated at creation (ADR 0005)
  presets?: readonly ModePreset[];                 // tuned Presets per Mode
  modes?: Partial<Record<ModeId, ModeDefinition>>; // Scenes the conductor moves through (ADR 0011)
  disableWorklets?: boolean;                       // force the native fallbacks (ADR 0008)
  qualityTier?: QualityTier;                       // 'full' | 'reduced'
}

interface Engine {
  start(): void;                                   // fades in (3.5 s)
  stop(fadeSeconds?: number): void;                // fades out to exact silence (Mode's own fade by default)
  interrupt(): void;                               // the system cut the sound: silent now, resumes from silence
  setMode(mode: ModeId, presetId?: string): void;  // cross-fades while playing (14–20 s)
  setLayerLevel(layer: LayerId, level: number): void;   // clamped, smoothed; an override
  setParameter(id: ParameterId, value: number): void;   // clamped, smoothed; an override
  resetOverrides(): void;                          // back to the Soundscape's own values
  setMacro(id: MacroId, value: number): void;      // listening macros (intensity, texture, movement…)
  setQualityTier(tier: QualityTier): void;
  setVolume(volume: number): void;                 // after the limiter, cubic taper
  setSleepTimer(seconds: number, windDownSeconds?: number): void;
  extendSleepTimer(seconds: number): void;
  cancelSleepTimer(): void;                        // a wind-down under way recovers smoothly
  setPreferenceBias(bias: PreferenceBias): void;   // personalisation's nudge to generation
  setNature(blend: NatureBlend | null): void;      // the Nature blender (ADR 0021), or off
  getState(): EngineSnapshot;                      // serialisable snapshot, incl. observed levels
  getOutputLevel(): OutputLevel;                   // { peakDbfs, rmsDbfs } of the actual output
  dispose(): void;                                 // idempotent; leaves the engine inert
}
```

Design rules behind it:

- **The engine never creates its own AudioContext.** It receives one ([ADR 0002](./adr/0002-injected-audio-context.md)). The live app creates it in the composition root inside a user gesture. Tests pass an `OfflineAudioContext`. The engine code path is identical in both cases.
- **Setters are fire-and-forget and never throw on out-of-range values.** A slider dragged past its end, or a stale stored preference, gets clamped to the safe range. Programmer errors (an unknown parameter id) are caught by the type system instead. An unknown id arriving at runtime from a stored preset is ignored and reported in the snapshot's diagnostics, not thrown, because a thrown error inside a pointer-move handler is not a reason to stop the music.
- **`start` and `stop` are synchronous and schedule their fades on the audio clock.** They must be callable directly inside a tap handler (iOS gesture rules), so they don't `await` anything. The UI learns that a fade-out has reached silence through the snapshot (and `subscribe`, once it exists), so it can suspend the context. Calling `start` during a fade-out never cuts the fading sound off: the fade reverses from its current level, so a Layer never sounds two Blooms (or two chords) at once. Only in the last 50 ms of a fade, too late to reverse safely, does the next Bloom start instead, the moment the old one is silent (see the glossary).
- **`getState` returns a snapshot, not live objects.** It is cheap, serialisable and safe to hand to React.
- **`dispose` is idempotent.** It stops sound immediately but click-free (a very short ramp, not a hard cut), disconnects every node, stops the control clock and makes later calls no-ops. It does **not** close the AudioContext, because it didn't create it.

### 4.2 The additions planned at the foundation, and what happened

Two additions were expected at the foundation:

- **`subscribe(listener): unsubscribe`** (handoff 5 or 6). The engine's state can change without a facade call: a fade completes, or the browser suspends the context when the phone locks. The UI adapter needs a change notification for `useSyncExternalStore`. Until then the adapter re-reads `getState()` after its own calls.
- **A generation-bias input for personalisation** (handoff 4). Personalisation nudges *how* sound is generated: the variation ranges and texture likelihoods, not just the current values. That may need a method that accepts a bias structure. It gets an ADR when it is designed.

**Soundscape loading (audio-engine ticket 01, [ADR 0005](./adr/0005-soundscape-loading-through-create-engine.md)).** Soundscape configurations arrive through `createEngine({ soundscapes })`, one optional input per Mode, and `setMode` selects one. No method was added. Inputs are validated once, at creation (`src/engine/soundscape/validate.ts`). Layers read the active Soundscape through their `LayerContext` when a Bloom starts.

**What happened.** `subscribe` was never added: the Audio Lifecycle controller (section 14) polls `getState()` every 250 ms and on its own calls, and notifies React through `useSyncExternalStore`. That proved enough, and kept the engine free of listener bookkeeping. The generation bias became `setPreferenceBias` (personalisation, handoff 4; see [personalisation-model.md](./personalisation-model.md)). Later additions (`interrupt`, `setVolume`, the sleep timer, overrides and `resetOverrides`, `setMacro`, `setQualityTier`) each added a method without changing an existing one.

Neither addition changes an existing method. Adding layers in handoff 2 must not change the facade at all: new layers just appear as new `LayerId` and `ParameterId` values.

---

## 5. Signal path and master output stage

```
 layer ─► layer gain ─┐
 layer ─► macro gain ─► layer gain ─┼─► mix bus ─► [reverb/delay sends ─► space macro gain] ─► master gain (+4 dB trim) ─► sub-sonic high-pass ─► guardrail low-pass ─► tilt shelf ─► safety limiter ─► soft-clip backstop ─► dispose gate ─► destination
 layer ─► layer gain ─┘                                                  (headroom)                                                 │
                                                                                                                                    └─► meter tap (splitter ─► AnalyserNode per channel)
```

**As implemented.** The mix bus is `connectSummed` in the layer bank (fixed-order summing, see section 6). The backstop is a `WaveShaperNode` (section 5.2); the dispose gate is a unity gain that ramps to zero when the engine is disposed. The meter tap reads the final output, so it measures what the listener hears: a `ChannelSplitterNode` feeds one `AnalyserNode` per channel (a single analyser would down-mix to mono and under-read stereo material), each holding the latest `OUTPUT_METER_FRAMES` (2048, ~43 ms at 48 kHz). The facade exposes it as `engine.getOutputLevel()`, returning `{ peakDbfs, rmsDbfs }` (−Infinity for digital silence and after dispose). It is a plain method rather than part of the snapshot so the visualisation can poll it on its own animation frame without going through React state (section 9). An offline-render test checks the reading against the rendered samples of the same window. **Space stage (audio-engine ticket 02, [ADR 0006](./adr/0006-procedural-reverb-impulse-response.md)).** The "reverb/delay sends" box is `src/engine/space/space-stage.ts`. Each Layer's level gain feeds the dry mix plus two engine-owned send gains (`<layer>.reverb-send`, `<layer>.delay-send`). The sends sum into the reverb input and the delay input. The reverb is one convolver with a procedurally generated IR, its return high-passed at 140 Hz and low-passed at the Soundscape's damping frequency. The delay is two cross-fed lines at long, unrelated times with damped feedback and a slow wander, and part of its output feeds the reverb. The wet return passes through its own fade envelope, moved with the Layers' start and stop, and is summed with the dry mix into the master gain.

The sub-sonic high-pass (section 5.1) sits between the master gain and the limiter, so rumble and DC never reach the limiter: a 2nd-order Butterworth `BiquadFilterNode` at 25 Hz (−13 dB at 12 Hz, DC removed, −0.5 dB at 41 Hz, −0.02 dB at 98 Hz). Tests feed the bus probe signals through the test-only engine entry and check those figures.

### 5.1 Gain staging

The design principle is that **the limiter should almost never work**. Headroom comes from gain staging. The limiter is a seatbelt, not the steering.

- Each layer's nominal output peak is designed to sit around **−18 dBFS**, so summing five or six partly correlated layers still leaves margin.
- The master gain stage targets normal programme peaks around **−6 dBFS** and an RMS level well below that. Ambient material at a sensible listening level is quiet, and the louder it is mastered, the less room there is for slow swells.
- The **ceiling is −1 dBFS sample peak**. That margin covers inter-sample overs in the device's DAC and resampling in the OS mixer, which a sample-peak limiter can't see.
- Sub-sonic content is removed before it reaches the master: a high-pass around 25–30 Hz on the mix bus. Inaudible energy below that still consumes headroom and drives small speakers into distortion.

**As implemented and measured, audio-engine ticket 08 (Chromium, five Layers, Seeds 1–3).** Each Layer soloed at nominal settings peaks at −21 to −27 dBFS before the trim (foundation −22.6, drone −22.1, pad −21.0, noise −22.5, texture −26.8). The full neutral mix peaked at −11.5 to −13.6 dBFS and measured −22.5 to −25.3 LUFS, so the master trim is **+4 dB** (`MASTER_GAIN_DB`), plus each Soundscape's own `output.gainDb` (±6 dB, for levelling the Modes): −18.5 to −21.3 LUFS, against sound design's −20 LUFS target, with programme peaks of −7.5 to −9.6 dBFS. The limiter stays idle on normal programme. With every Layer level, Parameter and macro at maximum, the output reaches about −10 LUFS, and the limiter and backstop hold it at −1.3 dBFS. After the high-pass, a **guardrail low-pass** (Butterworth at 1.5× the Soundscape's high-cut, 3–12 kHz) and a **tilt shelf** (2 kHz, 2 dB per dB/oct of tilt relative to the neutral Soundscape's, −9 to +1.5 dB) follow each Soundscape, gliding over 4 s. Details are in the development status, "Macros, gain staging and guardrails findings".

**Before ticket 08 (after the foundation review), one Layer.** One account, also stated in `harmonic-pad.ts`:

| Stage | Value | Measured |
| --- | --- | --- |
| Layer output, before the bus (harmonic pad, the only Layer) | `OUTPUT_GAIN` 0.038 after the pad's filter; Layer level 1 (cubic taper) | Peak −20.0 to −20.4 dBFS at default settings, RMS ≈ −31 dBFS; −18.4 to −18.9 dBFS at maximum level, brightness and movement (five Seeds, 45 s each). Theoretical worst case about −8.4 dBFS |
| Master gain | 1 (unity trim) | — |
| Output | Equal to the Layer level while the limiter is idle | Peak ≈ −20 dBFS. The `master bus` tests prove the limiter and backstop are idle at normal level (output exactly proportional to input) and hold −1.29 dBFS with the bus driven +60 dB |

So the headroom lives in the Layers, as the principle above says, and the master gain is a trim. With one Layer the programme is quieter than the −6 dBFS target. Handoff 2 measures the summed layer set and sets the master trim, rather than guessing now. The sub-sonic high-pass is built (see section 5).

Before the review, the pad peaked at about 0 dBFS before the bus and a 0.1 (−20 dB) master gain brought it down, which contradicted the −18 dBFS per-layer principle. The output level didn't change when this was rebalanced.

### 5.2 The safety limiter

The limiter is a `DynamicsCompressorNode` configured as hard as the spec allows: threshold just under the ceiling, ratio 20 (the spec maximum), knee 0, attack about 1 ms, release about 100–250 ms.

Its limits, stated honestly:

- **It isn't a true brick-wall limiter.** A 20:1 ratio still lets a sufficiently large overshoot through, and the node's look-ahead behaviour is implementation-defined. Chromium, Firefox and Safari implement the compressor differently, so the same settings don't behave identically across browsers.
- **It's tolerable for AURA because AURA has no sharp transients by design.** Slow pads and filtered noise don't produce the kind of instantaneous peak that defeats a compressor-based limiter.
- **The ceiling test decides whether that is enough.** If ticket 04 shows overshoot in Chromium at maximum drive, a gentle `WaveShaperNode` soft-clip stage (tanh curve, `oversample: '4x'`) goes after the compressor as an absolute ceiling. If that colours the sound audibly at normal levels (it shouldn't, because it's inactive below the ceiling), the next step is a small look-ahead limiter in an AudioWorklet. The worklet route gives true control at the cost of owning DSP code, which is why it isn't the first choice.

**As implemented (ticket 04).** The ceiling test showed the compressor alone overshoots in Chromium (up to +1.96 dBFS with +40 dBFS into it, plus a fixed makeup gain of about +0.9 dB), so the soft-clip backstop is in: a `WaveShaperNode`, identity below −3 dBFS and a tanh shoulder towards −1.2 dBFS, with 4× oversampling. With it the output holds −1.29 to −1.37 dBFS from 0 to +60 dBFS of drive. Because Layers peak around −20 dBFS, neither stage touches normal programme; a test proves it. Measurements are in the development-status document.

### 5.3 Fades and smoothing

Every audible change goes through a ramp. Concretely:

- **Start** fades the master in over roughly **3–4 s**. That's slow enough to feel like the room filling, not a switch being thrown.
- **Stop** fades out over roughly **2–3 s** and must reach **true zero**. `setTargetAtTime` approaches zero asymptotically and never arrives, so the stop fade ends with a short linear ramp to exactly 0 once the level is far below audibility. After that the engine can stop sources and the composition root can suspend the context to save battery.
- **Parameter changes** use `setTargetAtTime` from whatever the parameter's current automated value is. That is robust to a new change arriving mid-ramp. The alternative, `cancelAndHoldAtTime` followed by a linear ramp, is cleaner on paper but `cancelAndHoldAtTime` isn't available in every target browser (Firefox has historically lacked it), and reading `.value` mid-automation to fake it is unreliable.
- **Gain is ramped perceptually.** A linear-amplitude ramp sounds like it does nothing for most of its length and then rushes at the end. Level changes are mapped through a dB curve before ramping.
- **Frequencies are ramped in the log domain** (via `detune` in cents, or exponential ramps), so a filter sweep sounds even across its range.
- Each parameter definition carries its own smoothing time. A filter cutoff and a layer level don't want the same ramp.

---

## 6. The layer contract

Every sound layer (the foundation layer now; pads, drone, noise, texture and modulation in handoff 2) implements one contract. The facade never knows which concrete layers exist. It knows the contract and a registry.

A layer:

- **connects to the mix bus** through its own gain node, which the engine owns, so layer level can always be smoothed the same way however the layer is built inside;
- **declares a typed parameter set**: each parameter has an id, unit, safe range, default, mapping curve (linear, logarithmic or dB) and smoothing time;
- **supports smoothed level changes** through that gain node;
- **can be started, stopped and disposed**. Start and stop are scheduled at a context time and are always faded. Dispose disconnects everything and is idempotent;
- **draws all randomness from the random sub-stream it is given** (section 7), never from `Math.random`;
- **schedules its slow evolution through the control clock** (section 8), never through its own timers.

**As implemented (ticket 05).** The contract is `Layer` / `LayerDefinition` in `src/engine/layers/layer.ts`, and the registry is `src/engine/layers/registry.ts`: adding an entry there derives the new `LayerId` and `ParameterId` (`<layer>.<parameter>`) types without touching the facade. The engine clamps every value before a Layer sees it; the Layer applies it through `smoothTo` (`src/engine/params/parameter.ts`, a `setTargetAtTime` ramp with the definition's own smoothing time). Start/stop fades live inside each Layer (a Bloom with its own fade envelope from `src/engine/fade-envelope.ts`; a start during its fade-out reverses that fade), so there is no second fade at master level; the facade passes the fade-out time to `stop(fadeSeconds)`, a short one on dispose. Differences from the list above, for now: `start`/`stop` act at the current context time rather than taking one; parameter definitions carry no mapping curve yet (layer level uses a fixed cubic taper, 0.5 ≈ −18 dB, rather than a pure dB curve because it reaches exact silence at 0 without a special case and tracks a dB fader closely over the useful top half of its travel; see `levelToGain`); unknown ids arriving at runtime are silently ignored, with no snapshot diagnostics yet; and there is no control clock (section 8) yet.

**Additions in audio-engine ticket 06.** `LayerContext` carries the **generative director** (`src/engine/director/`). The director makes chord decisions on its own seeded timeline: jittered gaps, weighted choice with a two-chord memory, and a density walk. They're voiced by `voicing.ts` (register-dependent spacing, root in the bass where possible, least movement from the previous chord) and announced up to 12 s ahead on control-clock ticks. The harmonic pads subscribe and schedule each change on the audio clock: held common tones, equal-power cross-fades and a 10-voice pool, with the quietest outgoing tones released faster when the pool is short. Voices are created and released dynamically, so the Bloom contract gained `onRelease`/`onRevive` hooks, which stop a Bloom's own voices at its silence. Selecting a Mode while nothing is playing restarts the harmonic centre, modulation bank and director on fresh sub-streams and sets levels at once, so a session is fully described by Seed plus Mode. The control clock runs one tick chain for every subscriber.

**Additions in audio-engine ticket 03.** `LayerContext` also carries the engine's **harmonic centre** (the shared tonal root, chosen from the Soundscape by the Seed, so Layers never disagree about the key; the director moves it in ticket 06) and the **modulation bank** (section 8). `Layer.activity()` reports how much the Layer is sounding (0–1) from its own fade schedule. The engine multiplies it by the Layer level for the snapshot. The Bloom lifecycle (start, reverse-the-fade, release) is shared code in `src/engine/layers/bloom.ts`, which every Bloom-based Layer builds on. A Layer level or send of 0 now ends in exact silence (`smoothGainTo`: a glide, then exactly 0 at seven time constants).

Layers own their internal graph completely. A layer may use native oscillators, `AudioBufferSourceNode`s with generated buffers, or an AudioWorklet processor. The contract doesn't care, and tests can't tell, because tests only observe the output.

The foundation ships exactly one genuine layer (ticket 06): a soft, slowly drifting harmonic tone with gentle filtering. Its job is to prove the contract and the harness. It is not final sound design, but it must already meet the bar in `instruction.md`: a bare oscillator isn't acceptable.

**As implemented (ticket 06).** The layer is the harmonic pad (`src/engine/layers/harmonic-pad.ts`, Layer id `harmonic-pad`, Parameters `brightness` and `movement`), and it replaces the tracer tone. Its slow movement is audio-rate sine LFOs with seeded, unrelated rates and phases (section 8's first mechanism); there is still no control clock. Brightness and movement reach every live start instance (including one fading out) through `smoothTo` on its params. Design and measurements are in the development-status document. One engine-wide rule came out of it: Chromium sums three or more connections into one input in a run-dependent order, which breaks sample-identical renders, so graph code sums many sources with `connectSummed` (`src/engine/mix.ts`) and the layer bank does so for Layers.

---

## 7. Seeded randomness

All generative choices (which chord tone drifts next, how far a filter wanders, when a texture event happens) come from an injected **random source** built on a small seeded PRNG (for example mulberry32 or sfc32; a dozen lines, no dependency).

- **Determinism in tests.** The same seed gives a sample-identical render, so a test that asserts "no clicks over 60 seconds" is asserting about one specific, reproducible 60 seconds.
- **Variety in use.** The live app seeds from `crypto.getRandomValues` once per session. A session seed may later be stored with session history, so a session the listener liked can be revisited approximately.
- **Labelled sub-streams.** The engine derives an independent stream per layer from the root seed and a stable label (`random.fork('drone')`). Without this, adding a new layer in handoff 2 would shift every other layer's random sequence and silently change every existing render. With it, existing layers stay byte-for-byte stable as the engine grows.
- **Controlled, not uniform.** Raw uniform randomness sounds like randomness. The random source provides shaped helpers (bounded random walks, weighted choice, values drawn within designed ranges) and sound design specifies the ranges. Controlled randomness within designed ranges is a sound-design decision expressed in data, not something left to chance.

**As implemented (audio-engine ticket 01).** The helpers live in `src/engine/random/controlled.ts`: `boundedRandomWalk` (reflects off its bounds, with a maximum step), `weightedChoiceWithoutRepeat`, `smoothedValueNoise` (smoothstep-joined random points, so first-derivative continuous) and `jitteredIntervals` (no two near-equal gaps in a row, so events never fall into a pulse). Lint forbids `Math.random` anywhere in the engine. A helper draws only when there's a choice to make, so a single-option list leaves the stream, and every existing render, unchanged.

---

## 8. Time: the control clock and audio-rate modulation

AURA's evolution happens on two timescales, and each gets the right mechanism.

- **Continuous slow modulation** (gentle vibrato, stereo drift, filter breathing) runs at audio rate inside the graph: low-frequency `OscillatorNode`s feeding `AudioParam`s through gain nodes. It is sample-accurate, costs no main-thread JavaScript, and keeps running smoothly even if the main thread stalls.
- **Generative decisions** (choose the next harmonic target, start a texture event, begin a mode crossfade) are made in JavaScript by a **control clock** that wakes a few times a second and schedules `AudioParam` automation a couple of seconds ahead of `currentTime`. That look-ahead is the classic Web Audio scheduling pattern: a late timer callback delays a *decision*, never a *sound*, because what has already been scheduled plays on time.

The control clock has two drivers behind one interface:

- **Live:** a timer with look-ahead. It tolerates main-thread jank and the timer throttling browsers apply to background tabs.
- **Offline:** an `OfflineAudioContext` renders as fast as it can and ignores wall-clock timers, so the offline driver uses `context.suspend(t)` at regular render times, runs the clock's tick, then calls `resume()`. This is what lets tests exercise minutes of generative behaviour in seconds and get exactly the decisions the live app would make for the same seed.

**As implemented (audio-engine ticket 03, [ADR 0007](./adr/0007-audio-clock-lookahead-scheduling.md)).** `src/engine/clock/control-clock.ts`. Live, the driver is a silent `ConstantSourceNode` per tick, whose `ended` event follows the audio clock (not throttled like timers in background tabs), rather than a timer. Generative values sit on a fixed 4 s grid from engine creation, are drawn in grid order and are scheduled 12 s ahead, so output doesn't depend on tick timing. The first user is the **modulation bank** (`src/engine/modulation/modulation-bank.ts`), the shared sources of slow movement:

| Source | Kind | Value |
| --- | --- | --- |
| `lfo-slow`, `lfo-medium` | Native sine oscillators, 125–250 s and 40–80 s periods (÷ the Soundscape's rate scale) | ±1 |
| `drift-a`, `drift-b` | Smoothed value noise (23 s and 37 s points) on `ConstantSourceNode`s | ±1 |
| `brightness` | Bounded random walk within `variation.brightness` | Offset from the range's centre, in brightness units |
| `swell` | Bounded random walk within `variation.swellDb` | Gain factor − 1 |

A Layer turns its routing table into a modulation signal with `modulation.signal(routes, scale)`: one depth gain per route (`depth × depthScale × scale`), summed in a fixed order, fanned out to every AudioParam that shares the movement. Every target receives one connection, which keeps renders sample-identical (section 6). Shared sources make Layers breathe together, and per-Layer depths and signs keep any two from moving in lockstep.

---

## 9. Where later phases plug in

The plan as written at the foundation. Where each phase actually attached is noted after the table.

| Phase | Attaches at | What it must not do |
| --- | --- | --- |
| Handoff 2: full layer set, modulation, reverb/delay | New layers implementing the layer contract; send effects on the mix bus; new `ParameterId`s | Change the facade's existing methods |
| Handoff 3: sound design | `ModeLibrary` data passed into `createEngine`; `setMode` crossfades between mode configurations | Import engine internals; express a mode as a special case in engine code |
| Handoff 4: personalisation | Pure functions in `src/personalisation/` that take a profile plus a mode definition and return parameter values and generation biases, applied through the facade | Touch Web Audio; be anything other than explainable (every adjustment traceable to recorded inputs) |
| Handoff 5: UI | `useEngine` adapter over the facade (`useSyncExternalStore` once `subscribe` exists); visualisation reads parameter values from the snapshot and level from the meter tap | Hold engine nodes; drive the visualisation through React state at frame rate |
| Handoff 6: storage, PWA, lifecycle | Repositories in `src/storage/` (preferences, presets, session history, feedback, profile) behind interfaces; composition root handles context suspension, resume and interruption | Let the engine know storage exists; imply cross-device sync |

**As shipped.** Handoff 2 attached as planned (new Layers, the space stage, macros) without changing a facade method. Handoff 3's data arrives through `createEngine({ presets, modes })`, from `src/engine/modes/` (section 2). Handoff 4 is the `src/personalisation/` package, applied through `setPreferenceBias` and macro values. Handoff 5's adapter is the Audio Lifecycle controller with `useSyncExternalStore` over polled snapshots; the visualisation reads parameters from the snapshot and level from `getOutputLevel()` on its own frame loop. Handoff 6's repositories live in the personalisation package's Local Store and the app's services (section 14).

**Storage seam in more detail.** IndexedDB holds preferences, presets, session history, feedback and the profile. Storage exposes repositories with plain-data types, so personalisation and the UI never see IndexedDB transactions. The export/import format is a versioned JSON document that the user can read. `localStorage` holds only small, non-sensitive UI preferences, such as the last selected tab.

**Visualisation seam.** The visualisation is driven by the audio *parameters* (where the harmonic centre is, how much movement there is, filter brightness) plus a smoothed level from the meter tap. It reads them on its own `requestAnimationFrame` loop through a non-React accessor. Pushing 60 updates per second through React state would waste the battery the audio needs.

---

## 10. Browser limitations, stated honestly

These are constraints AURA has to design around, not bugs it will fix.

**Autoplay.** Every target browser requires a user gesture before audio can start. The AudioContext is created (or resumed) synchronously inside the first tap's event handler, in the composition root. iOS Safari is the strictest: the `resume()` call has to happen in the gesture's call stack, not after an `await`. The app never tries to play on load.

**iOS silent switch.** By default, Web Audio on iOS obeys the ring/silent switch, so with the switch on silent AURA is inaudible while video elsewhere plays fine. Where Safari exposes the Audio Session API (`navigator.audioSession.type = 'playback'`), AURA sets it. On older iOS versions the known workaround (playing a silent media element to promote the audio session) is fragile, and handoff 6 decides whether it's worth it.

**Background playback and screen lock.** This is the biggest product risk, and it hits Sleep mode hardest. Mobile browsers, iOS Safari above all, may suspend or interrupt Web Audio when the page is backgrounded or the screen locks. Routing the engine's output through a `MediaStreamAudioDestinationNode` into an `<audio>` element, together with the Media Session API, *can* keep playback alive and show lock-screen controls on some iOS versions, but the behaviour has changed between releases. AURA will investigate this in handoff 6, test it on real devices, and describe only what was verified. **AURA will not promise uninterrupted background or screen-locked playback.** If it isn't achievable, Sleep mode is designed for a screen left on (dimmed, minimal UI) and says so.

**Interruptions.** Phone calls, Siri and other apps taking audio focus move the context into `suspended` or, on iOS, `interrupted`. The engine reports the state; the composition root offers resume. Auto-resume without a gesture isn't reliable on iOS.

**AudioWorklet.** Supported in all current target browsers (Chromium, Firefox, Safari 14.1+). It requires a secure context (HTTPS or localhost), and module loading has bundler quirks under Vite (worklet files have to be emitted as separate URLs). Processors run on the real-time audio thread, so `process()` must not allocate: garbage collection there causes audible dropouts. AURA uses worklets only where native nodes can't do the job (see the [dependency strategy](./dependency-strategy.md)).

**Implementation differences.** `DynamicsCompressorNode`, `ConvolverNode` performance and oscillator band-limiting all differ between engines. The automated suite runs in Chromium ([ADR 0003](./adr/0003-vitest-browser-mode-over-node-polyfill.md)). It verifies the *engine's logic* (smoothing, clamping, fades, determinism) and Chromium's sound. Cross-browser *sound* is verified by listening on real devices in handoff 7.

**Output device changes.** Plugging in headphones or connecting Bluetooth can change the sample rate or briefly interrupt output. The engine uses the context's native sample rate and never forces one, which avoids an extra resampling stage and survives device changes without re-tuning. Bluetooth adds latency, which doesn't matter for ambient audio.

---

## 11. Performance budget

Richness costs CPU, and CPU costs battery. AURA plays for hours, often on a phone, often while the listener is doing something else. The budget is written down now so every layer added in handoff 2 is checked against it rather than discovered later.

| Budget item | Target | Why |
| --- | --- | --- |
| Audio-thread load, mid-range phone (A13-class iPhone / equivalent Android) | Average render time ≤ **30%** of the render-quantum duration; never above **60%** | A 128-frame quantum at 48 kHz is ~2.67 ms. Running near 100% means dropouts the moment the OS does anything else. |
| Audio-thread load, desktop | Average ≤ **10%** | Headroom for other tabs and apps. |
| Live AudioNodes at steady state | ≤ **450**, including during restarts: a sanity cap against runaway graphs (leaks, unbounded voices), not the cost budget (150 until audio-engine ticket 04, 175 until 05, 250 until 08, 275 until the beat and nature were combined, 300 until ADHD became a Mode; see below) | Measured in ticket 05: a constant-gain node costs about 0.03% of a desktop core, so node count is a weak proxy for cost. What costs is the convolver (IR length), oscillators and worklets, each capped separately, and the real target is audio-thread load on a phone (first row), measured in ticket 10. |
| Simultaneous sounding oscillator voices | ≤ **32**, including during restarts | Pads get richness from detuning and filtering, not voice count. |
| LFO oscillators (sub-audio `OscillatorNode`s) | ≤ **16**, including during restarts | A native oscillator costs about the same per quantum at 0.01 Hz as at 100 Hz, so modulation sources are budgeted too. Share LFOs between targets (separate depth gains, opposite directions) rather than giving every parameter its own. |
| Restart overlap | **None**: one Bloom per Layer at any instant | A start during a fade-out reverses that Bloom's fade (section 4.1), so a restart costs nothing extra and two chords never overlap. In the last 50 ms of a fade the next Bloom waits for silence instead. |
| Quality tier `reduced` (ticket 10) | 6 pad voices, half the texture events (2 at once, 1 tonal), room ≤ 2.5 s; ≤ 24 sounding oscillators | Offline render 15.2× real time against 12.2× full (60 s, desktop). Live CPU on phones still to be measured |
| Sounding oscillators during a Soundscape transition | ≤ **42** for the transition's length (ticket 09) | The foundation's and drone's outgoing Blooms overlap their successors (measured 37 against 21 steady). Back within 32 once they end |
| `ConvolverNode`s | **1** shared reverb send, impulse response ≤ ~5 s | Convolution is the most expensive common node, and cost scales with IR length. Per-layer reverbs are rejected. The reduced tier feeds an algorithmic room in an AudioWorklet instead, at a fraction of the cost ([ADR 0020](./adr/0020-algorithmic-room-for-the-reduced-tier.md)); only one room is ever fed. |
| AudioWorklet processors | ≤ **4** active | Each adds a JS processing callback on the audio thread. |
| Control-clock ticks | ≤ **4 Hz**, ≤ **2 ms** of JS per tick | Generative decisions are slow by design. More frequent ticks buy nothing audible. |
| Visualisation | Paused when hidden; frame rate capped (30 fps option on mobile); static under reduced motion | Visuals must never compete with audio for the battery. |
| When stopped | Context **suspended** after the fade-out completes | A running AudioContext keeps the audio thread and the output device awake even when silent. |

**Measured (foundation, harmonic pad only; `src/engine/performance.test.ts` counts every node the engine creates and every oscillator's start/stop time, and fails if the budget is exceeded):**

| | Playing, and at every instant through any restarts |
| --- | --- |
| Live AudioNodes | 220 with no texture event sounding, at most 255 with the most events the texture holds (sanity cap 275). Ticket 08 added constant gains (per-Layer macro gains, a space macro gain per send, a depth gain per modulation source) and two master biquads (guardrail and tilt). Before ticket 08, 208: pad 66, foundation 33, organic noise 20 (worklet path), drone 15, texture 12 with its level, sends and mix sums (plus up to 35 in events), space stage, sends and dry/wet sum 23, master bus and meter 9, Layer gains, sends and mix sums 24, modulation bank 4 constant sources, plus the worklet probe and stand-in |
| Sounding oscillators | ≤ 32 at every instant through 300 s of chord changes with texture at the busiest rate (test); about 18–22 between changes (pads 2 per voice, foundation 6, drone 4, texture at most 2 tonal events) |
| LFO oscillators | 3 (modulation bank 2, delay wander 1): the pads' own 9 went in ticket 06 |
| Convolvers | 1 (the space stage's reverb, IR ≤ 5 s) |
| AudioWorklet processors | 1 (organic noise, all three streams in one processor) |

**Ticket 05 replaced the node budget with measurement.** The organic noise Layer would have taken the graph to 196 nodes, over the 175 set a ticket earlier. So instead of moving the proxy again, offline render speed was measured (headless Chromium, desktop, 60 s renders, best of three):

| Engine | Render speed |
| --- | --- |
| Full engine, ticket 04 (pad, foundation, drone, space stage) | 15× real time |
| The same plus 200 extra constant-gain nodes in a chain | 13× real time |
| Pad alone (other Layers at level 0, still processing) | 15× real time |
| Full engine with the reverb at 0.5 s instead of 4.5 s | 23× real time |
| Full engine with organic noise (worklet), ticket 05 | 11× real time |

So 200 gain nodes cost about as much as 4 s of reverb tail does, and much less than one more Layer. The cost levers are the convolver's IR length (the quality tier shortens it, ticket 10), the oscillator count and the worklets, which keep their caps. The node figure stays only as a sanity cap (250) that a leak or an unbounded voice pool would trip.

**History: the cap went from 300 to 450 on 2026-11-30**, when ADHD became its own Mode (soundscape-library ticket 04). ADHD is the first flagship to play every Layer, the beat (on the drum machine) and texture events at once: 336 nodes built, 426 at its busiest (Intensity, Texture and Density at 1) while four texture events hold theirs; Deep Focus is 262. Every addition is bounded (four events, eight hits), and the caps that track cost hold: 22 sounding oscillators of 32, 3 LFOs, one convolver. A phone run of ADHD is PENDING with the other device checks.

**Before that, the cap went from 275 to 300 on 2026-11-30.** The Pulse Layer (ADR 0019) and the nature bus (ADR 0021) were each built under 275, and together reach 279–280 at the busiest Mode (Creative, with Intensity, Texture and Density at 1). Both are fixed graphs with their own caps on what they add while sounding (the Pulse at most 8 hits, nature at most four sources), and both are silent by default. The cap still trips on a leak or an unbounded pool long before 300 matters for cost, which the convolver, oscillator, LFO and worklet caps track.

**History: the node budget went from 150 to 175 in audio-engine ticket 04, and this is why.** Ticket 03 used all 150. For the drone, the sound-neutral consolidations available came to 4 nodes: the pad's pitch-drift depth gains are now shared by LFO and sign, and the delay is high-passed once on the way in instead of once per feedback line. The drone costs 21 (15 for its Bloom, plus its level, its two sends and three summing nodes), which takes the total to 168. The only larger saving would be restructuring the pad's per-oscillator stereo (about 38 of its 66 nodes are panners and per-partial depth gains). That would change its sound, and ticket 06 rewrites the pad as a voice pool anyway, so the work would be thrown away. Node count is also a weak proxy: about half the graph is constant-gain `GainNode`s that cost almost nothing per quantum. The caps that track real cost don't move: 32 sounding oscillators (22 used), 16 LFOs (12), 1 convolver. Two conditions come with the raise:
- Ticket 06's voice-pool pad must be designed to a node figure that leaves room for noise (05) and texture (07) within 175.
- Ticket 10 replaces this proxy with measured audio-thread load (desktop and phone), which is the budget that actually matters.

Before the foundation review the pad used 20 LFOs (one per modulated parameter, 32 oscillators in all) and about 80 nodes per Bloom, and rapid restarts could stack any number of Blooms. Sharing LFOs between partials brought it to 9 without changing the character of the drift (the long-render drift tests still pass unchanged). A restart then still ran two Blooms for up to 2.5 s (18 LFOs, over budget, and two different chords overlapping); a restart now reverses the fade instead. The performance test checks the counts every 5 ms through a sequence of restarts, including one in the last moments of a fade-out.

**How it's measured.** The Chrome DevTools WebAudio panel reports render capacity and callback timing for a live context. Handoff 2 records measurements per layer in the development-status document. As a coarse regression signal, the offline harness can report the real-time factor of a fixed render (for example, a 60 s render at a fixed seed). It's noisy across machines, so it's a trend indicator, not a pass/fail gate. Measurements on a real phone are required before handoff 2 is called done.

**Mobile speaker reality.** Phone speakers reproduce very little below about 200 Hz. A drone that is all fundamental vanishes on a phone. Deep layers therefore carry harmonic content that implies the fundamental (the missing-fundamental effect), and every mode is checked in mono on a phone speaker during the listening pass. That is also why stereo movement must stay mono-compatible: decorrelation tricks that cancel in mono are rejected.

---

## 12. Significant decisions and their trade-offs

| Decision | Chosen | Rejected | Trade-off accepted |
| --- | --- | --- | --- |
| Engine independence | Engine has no React/DOM imports; single facade | Engine as React hooks/context | Some adapter boilerplate in the UI, in exchange for offline testability and audio isolated from UI scheduling ([ADR 0001](./adr/0001-engine-ui-separation.md)) |
| AudioContext ownership | Injected from outside | Engine creates its own | The composition root must handle gesture unlock itself; in return the same engine code runs live and offline ([ADR 0002](./adr/0002-injected-audio-context.md)) |
| Test environment | Vitest browser mode in real Chromium | Node Web Audio polyfill | Slower test start-up and a Playwright install, in exchange for spec-true Web Audio and AudioWorklet behaviour ([ADR 0003](./adr/0003-vitest-browser-mode-over-node-polyfill.md)) |
| Synthesis toolkit | Native nodes first, AudioWorklet where needed | Tone.js as the foundation | We write our own envelopes, scheduling and voice handling. In return we get full control over every parameter and no second context or transport model ([ADR 0004](./adr/0004-tone-js-policy.md)) |
| Safety limiter | `DynamicsCompressorNode` as limiter, plus soft-clip backstop if tests show overshoot | Worklet look-ahead limiter from day one | Not a mathematically perfect ceiling across browsers; acceptable because gain staging keeps it idle and AURA has no sharp transients |
| Parameter smoothing | `setTargetAtTime` from current value; perceptual (dB/log) mapping | `cancelAndHoldAtTime` + linear ramps | Exponential approach needs an explicit final step to reach exact zero; in return it's interruption-safe and portable |
| Sound design representation | Typed data interpreted by the engine | Per-mode engine code | The configuration schema has to grow carefully; in return modes are persistable, biasable by personalisation and share tested machinery |
| Randomness | Seeded PRNG with labelled sub-streams | `Math.random` | A few lines of code and discipline; in return renders are reproducible and stable as layers are added |
| State in the UI | `useSyncExternalStore` over the engine snapshot | Redux/Zustand/etc. | None worth naming. The engine already *is* the store for audio state |

---

## 13. What this document does not decide

Deferred on purpose, to the phase that has the information:

- Concrete layer designs, the reverb impulse-response strategy, and modulation routing details: handoff 2.
- The harmonic vocabulary and variation ranges of each mode: handoff 3.
- The preference model's weights and decay: handoff 4.
- The styling approach, typography and visualisation technique (Canvas 2D or WebGL): handoff 5.
- The IndexedDB schema, the service-worker strategy, and whether the iOS background-playback bridge is viable: handoff 6.

---

## 14. App composition and the audio lifecycle

As shipped (handoffs 5–8).

**Composition root.** `src/main.tsx` builds the production services (`src/app/production.ts`) and renders `<App services>`. `AppServices` is the app's only route to the outside world: `audio` (the Audio Lifecycle controller), `personalisation` (a host over the model and its store), `settings` (the interface settings repository, decoding through its codec), `storage` (Local Store status, problems and persistence requests), `catalogue` (the Preset list and the Soundscapes offered) and `now` (the clock). Tests pass stand-ins for each (`src/app/testing/test-services.ts`), so the whole app runs in a component test with a controlled clock and a recording engine over a real, unrendered `OfflineAudioContext`.

**The Audio Lifecycle controller** (`src/app/engine-host.ts`, [GLOSSARY](../GLOSSARY.md)). It owns the live `AudioContext` and engine and presents one **Playback state** to the interface (`idle`, `starting`, `playing`, `pausing`, `paused`, `interrupted`, `device-changed`, `unavailable`) with a typed problem. It:

- creates or resumes the context synchronously inside the tap (iOS gesture rules), and reports `blocked` if it doesn't run within 1.5 s;
- queues calls made before the engine exists, keeping only the latest per control;
- detects a suspension it didn't ask for (a call, Siri, another app) and calls `engine.interrupt()`, so a resume fades in from silence rather than jumping in at full level;
- recovers a closed context with a new engine set up as the last one was;
- suspends the context once a stop fade has reached silence, to save power;
- keeps the sleep timer's deadline on the wall clock as well, so a timer that ran out while the page was frozen still ends the session on time;
- takes platform signals (`src/app/platform-signals.ts`): output-device changes (pause by default, ADR 0016), Media Session actions from the lock screen, and a BroadcastChannel so only one tab plays.

**The listening controller** (`src/app/listening/controller.ts`). One plain TypeScript module owns what plays and how a session is recorded: the initial open on the stored Mode and choice, choosing a Soundscape (settings, engine, remembered controls and personalisation signals), switching category, following a stored change, restoring the controls on every engine start, and the session's lifetime — pause grace, checkpoints, the hidden-page checkpoint, the page-hide ending and sleep-deadline classification. The Listening view subscribes and renders, keeping only presentation state; product rules no longer live in effects and callbacks. The personalisation host's stateful half is its `session` kernel (`src/app/personalisation-host.ts`), and the interface settings are decoded by one codec (`src/app/settings.ts`).

**Offline and updates.** A generated service worker precaches every built file; updates wait until playback is paused and the listener accepts (ADR 0017).

**End-to-end seam.** `e2e/` builds a production bundle with a test hook (`window.__aura`: the controller's state and the output level) and drives it in Chromium, Firefox and WebKit, with a network guard that fails any request leaving the app's origin.
