# AURA dependency strategy

Every dependency is a cost. It's code we didn't write running inside a product whose core runs on a real-time audio thread. It's bytes that have to be cached for offline use. And it's an upgrade we'll have to take later. A dependency earns its place only if it does something we can't do well ourselves in reasonable time, or does it far more reliably.

The exact package set and versions are fixed by the scaffold (ticket 02) and `package.json` is the source of truth. This document sets the **policy** and the **reasons**, and is updated whenever a dependency is added or removed.

## Rules

1. **Justify before adding.** Every new dependency gets an entry below: what it does, why it's needed, and which alternatives were rejected. No entry, no dependency.
2. **Runtime dependencies are scrutinised hardest.** Dev-only tooling (build, test, lint) never reaches the listener. Runtime dependencies end up in the bundle and, for the engine, on the audio path.
3. **The engine has zero runtime dependencies.** `src/engine/` uses only the Web Audio API. Anything it needs (a PRNG, smoothing curves, a WAV writer for tests) is small enough to write and test ourselves.
4. **Nothing loads from the network at runtime.** No CDNs, no Google Fonts, no remote icons, no analytics. Fonts and assets are self-hosted in the repo and bundled, so the PWA works offline (handoff 6) without rework.
5. **Prefer the platform.** If a browser API does the job (Web Audio, IndexedDB, `useSyncExternalStore`, CSS), use it before reaching for a library.

## Audio: native Web Audio, AudioWorklet or Tone.js

This is the most consequential dependency decision in AURA, so it gets an explicit rule (recorded in [ADR 0004](./adr/0004-tone-js-policy.md)):

1. **Native Web Audio nodes are the default.** Oscillators, gains, biquad filters, the convolver, delays, stereo panners and the compressor run as optimised native code. They're sample-accurate and cost nothing on the main thread. Most of AURA's sound is built from them.
2. **AudioWorklet when native nodes can't do it well.** Use a processor when you need sample-level control that no combination of native nodes provides cleanly. Expected cases:
   - custom noise colouring (pink, brown or spectrally shaped noise that evolves, without looping a pre-rendered buffer);
   - smoothing-sensitive or stateful generators (chaotic or random-walk modulators at audio rate, granular textures);
   - metering that native nodes don't offer (RMS and true-peak estimation for the visualisation and safety checks);
   - a look-ahead limiter, if the compressor-based limiter fails the ceiling test.
   Processors must be allocation-free in `process()` and stay within the [performance budget](./architecture.md#11-performance-budget).
3. **Tone.js only case by case, with a recorded benefit.** It isn't used in the foundation. Before it can be introduced for a specific job, an entry here must show all of the following:
   - the specific Tone.js feature, and the quality-relevant work it saves that we couldn't reasonably build on native nodes;
   - that it works on AURA's injected AudioContext, including an `OfflineAudioContext` in tests, without Tone owning its own context, its own transport, or the scheduling model;
   - the bundle cost of what we actually import;
   - why the feature can't simply be studied and reimplemented in our own code.

**Why Tone.js isn't the default, even though the brief mentions it.** Tone.js is a fine library for *musical sequencing*: transports, tempo, notes, instruments. AURA's sound is mostly slow parametric drift and long crossfades, not sequenced notes, so Tone's central abstraction (the Transport) solves a problem AURA doesn't really have. Its convenience layers (wrapped signals, its own context management) put an abstraction between us and the `AudioParam`s whose smoothing and clamping we need to control precisely. It also brings a second idea of "the context" that complicates the injected-context design and offline testing. What we'd get from it (envelopes, LFO wrappers, effects) is a few dozen lines each on native nodes. The decision isn't permanent. It's a default with a clear bar for exceptions.

## Planned dependencies

### Runtime

| Package | Purpose | Why it's justified | Rejected alternatives |
| --- | --- | --- | --- |
| `react`, `react-dom` | UI rendering | Chosen stack. Mature, well understood, and `useSyncExternalStore` fits the engine-snapshot model exactly | Preact (smaller, but compat-layer edge cases for a modest saving; can be reconsidered if bundle size ever matters); Svelte/Solid (off-stack) |
| `@fontsource-variable/manrope` | The interface's one typeface (handoff 5), as locally bundled `woff2` files: Vite copies them into the build, so nothing loads from the network | One variable font covers every weight in a single file per script subset (the browser loads only the subsets a page uses, Latin here). Manrope's open, slightly geometric forms stay legible at small sizes on a dark background and read calm at light weights. OFL licensed | Google Fonts (network, breaks offline); committing the files by hand (same files, but loses the package's licence and update trail); the system font (fine, but no consistent identity across iPhone and desktop) |

That is the complete runtime list (the font added in handoff 5). Everything below is either dev-only or deferred to a later phase.

### Development and build (never shipped)

| Package(s) | Purpose | Why it's justified | Rejected alternatives |
| --- | --- | --- | --- |
| `typescript` (strict, no implicit any) | Type checking | Chosen stack; strict types catch unit/range mistakes in parameter code early | Loose TS / JS |
| `vite`, `@vitejs/plugin-react` | Dev server, production build | Chosen stack; fast, handles worklet module URLs, first-class PWA plugin ecosystem | webpack (slower, more configuration), Parcel |
| `axe-core` | Automated accessibility scans in the app tests (QA, handoff 7) | The reference engine for WCAG rule checks; dev-only, never shipped | Hand-written checks only (they miss rules), `@axe-core/playwright` (a wrapper we don't need: the scans run in the browser test page directly) |
| `vitest`, `@vitest/browser-playwright`, `playwright` (Chromium) | Tests running against the browser's real `OfflineAudioContext` | Spec-true Web Audio and AudioWorklet behaviour; shares Vite's config and transforms ([ADR 0003](./adr/0003-vitest-browser-mode-over-node-polyfill.md)) | Jest (separate transform pipeline, Node-only); a Node Web Audio polyfill (`node-web-audio-api`, `web-audio-test-api`): behaviour drifts from browsers and worklet support is partial or missing |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals` | Lint, including the engine-boundary `no-restricted-imports` / `no-restricted-globals` rules | The boundary rule is part of the architecture, not a style choice | Biome (fast and a viable alternative, but typescript-eslint's type-aware rules and the official React hooks plugin are more mature; reconsider if lint time ever becomes a problem) |
| `@types/node` | Node types for the config project (`tsconfig.node.json`): `vite.config.ts` reads `process.env.AURA_WRITE_RENDERS` to decide whether test renders are written as WAVs | The config files run in Node, and strict type-checking them needs Node's globals typed. Scoped to the config project only (`types: ["node"]`); the app project doesn't see Node types, so engine and UI code can't accidentally use them | Untyped config (`// @ts-nocheck` or excluding the config from `tsc -b`), which gives up checking the one file that wires the test harness |
| `prettier` | Formatting | Removes formatting from reviews; agents and humans produce the same output | Hand formatting |

The scaffold may need small companion packages (types, the Vitest Playwright provider package). These count as part of the entries above and need no separate justification. Anything else does.

### Deferred: decided in the phase that needs them

| Need | Phase | Leaning | Alternatives under consideration |
| --- | --- | --- | --- |
| IndexedDB access | Handoff 6 (decided) | **No dependency.** Raw IndexedDB behind the Local Store (`src/personalisation/store.ts`), whose small helpers handle transaction lifetimes and whose contract suite runs against real IndexedDB. See ADR 0014 | `idb` (the earlier plan: ~1 kB and good, but it would mean rewriting a working, tested store for no listener-facing gain); Dexie (larger, with its own query model); localForage (falls back to storage we don't want) |
| PWA / service worker | Handoff 6 (added) | `vite-plugin-pwa` (dev-only, build-time; Workbox's `generateSW`). Keeping a precache list of hashed assets correct by hand is error-prone, and the plugin emits a plain service worker with no runtime dependency: the app registers it itself (`src/app/pwa.ts`), so `workbox-window` isn't used. `npm audit` reports moderate advisories in its build-time `glob`/`minimatch`; they only ever read our own build config and `dist/`, never shipped code or user input | A hand-written service worker (full control, but we'd own cache-busting bugs) |
| Styling | Handoff 5 | Plain CSS with CSS custom properties, via Vite's built-in CSS Modules. No dependency | Tailwind (a utility layer and build step for a small, bespoke UI); CSS-in-JS runtimes (runtime cost; no benefit here) |
| Visualisation | Handoff 5 | Hand-written Canvas 2D or WebGL. No dependency | three.js (large for abstract 2D forms); animation libraries (they animate DOM, while the visualisation is a render loop driven by parameters) |
| Fonts | Handoff 5 | Self-hosted `woff2` files committed under `src/assets/fonts/` (or via a package that ships the files locally, such as `@fontsource/*`) | Google Fonts or any CDN: breaks offline, leaks requests |
| Icons | Handoff 5 | Inline SVG components. No dependency | Icon font or icon package (most of it unused) |
| Routing | Handoff 5 | None. A handful of views switched by state | react-router (unnecessary for a small single-page instrument) |
| State management | Any | None. The engine snapshot plus React state | Redux, Zustand, Jotai (they solve problems we don't have) |

### Explicitly rejected for now

- **Tone.js** in the foundation (see above and ADR 0004).
- **`standardized-audio-context`**: it smooths over historical browser differences, but current target browsers implement the spec closely enough, and the wrapper sits in the hot path of every node we create.
- **Any cloud or AI API**: contrary to the product principles; all generation and learning stay on the device.
- **Analytics or telemetry of any kind**: personal data stays on the device.
