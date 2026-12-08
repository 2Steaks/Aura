# AURA

Generative ambient sound for focus, relaxation and sleep, made live in your browser. AURA never loops a recording: each session is generated afresh within a designed character and changes slowly enough to fade into the background. It is local-first: there is no server and no account, it works offline once loaded, and everything it keeps stays on your device.

AURA makes no claims about your brain or your health. It's a soundscape to work, think, unwind or fall asleep to.

## Quick start

You need Node.js 22 or newer and npm.

```sh
npm install
npm run dev        # open http://localhost:5173
```

To build the static app and serve it locally:

```sh
npm run build      # the production app in dist/
npm run preview    # serves dist/ at http://localhost:4173
```

`dist/` is a static site that any HTTPS host can serve. Offline use and installing need HTTPS (or `localhost`). A `Dockerfile` serves it with nginx on port 80. See [docs/install.md](docs/install.md) for hosting and for installing AURA as an app on iPhone, Android and desktop.

## Using AURA

1. Choose a category at the bottom of the screen: **ADHD**, **Sleep**, **Focus** or **Relax**. Each has its own sound world, not the same sound at a different speed.
2. Tap a Soundscape from the tiles above them: it plays, and the category remembers it. Nothing plays until one is chosen, and a category without Soundscapes (Sleep and ADHD for now) shows nothing to play.
3. **Pause** fades the sound out; **Play** brings it back. Switching category while playing cross-fades to the Soundscape chosen there, or fades out if none is.
4. Tap **Sound controls** (the sliders beside Play) to shape what's playing. Each Soundscape shows only its own controls:
   - music Soundscapes: **Intensity**, **Texture**, **Movement** and an optional **Beat**;
   - **Soft Noise** (Focus): a **Colour** field, darker to brighter and lighter to deeper;
   - **Nature** (Relax): a grid of nine outdoor sounds (birds, brook, rain, leaves, wind, thunder, bonfire, crickets, waves). Drag the marker to blend them.

   Volume and a **timer** are always there. Sleep's timer sits on the main screen and winds the sound down gently before it stops.
5. Tap the **heart** to save what's playing as a favourite.

On a computer, **Space** plays and pauses, and **1–4** choose the categories in the order shown.

AURA opens where you left it: the last category, with each one's controls as you set them. It learns gently from what you choose, how long you listen and the optional rating after a session, and nudges each Mode's sound within its character. There's no machine learning and nothing leaves the device.

The **Menu** (top right) has two screens:

- **Settings**: how AURA looks and behaves (the session timer, how soon the controls hide, visuals, reduced motion, sleep timer defaults, battery saver, keeping the screen awake, what happens when headphones change, installing).
- **Privacy & data**: what AURA keeps and how much space it uses. You can **export** it all as a readable JSON file, **import** a file (this replaces your data rather than merging), reset what it learned, or delete everything. Nothing syncs, so export and import are how your data moves to another device.

On iPhone, locking the screen may pause the sound. That's a limit of web apps on iOS. The full guide is [docs/user-guide.md](docs/user-guide.md), and what AURA can't do is in [docs/known-limitations.md](docs/known-limitations.md).

## Development

On a fresh machine, also install the browsers the tests run in:

```sh
npx playwright install chromium            # unit and render tests
npx playwright install firefox webkit      # optional: cross-browser end-to-end tests
```

| Command | What it does |
| --- | --- |
| `npm run verify` | Typecheck, lint, tests, production build, then the end-to-end suites. This is what "verified" means |
| `npm test` | All unit and offline-render tests once (Vitest in headless Chromium) |
| `npx vitest run <file>` | One test file; add `-t "<name>"` for one test |
| `npm run e2e` | Build, then the end-to-end suites in Chromium, Firefox and WebKit |
| `npm run typecheck` / `npm run lint` | TypeScript (strict) / ESLint and Prettier. `npm run format` fixes formatting |
| `npm run test:renders` | Saves every test render as a 32-bit float WAV in `renders/` for listening |
| `npm run audition` | Renders each Mode's flagship for critical listening, with measurements |
| `npm run audit` | The slow QA audit: full sweeps, the build and every end-to-end suite |
| `npm run import-piece -- <piece>.aura.zip` | Imports a piece from soundscape-skills, AURA's studio: data, recipe, fixtures, levelling, comparison and verify, in one step (ADR 0030) |
| `npm run soundscape -- soundscapes/<id>` | Compiles, renders and levels an imported Soundscape's recipe |

Add `?dev` to the address (`http://localhost:5173/?dev`) for the developer view, which shows the engine's state and every control.

### Where things are

- `src/engine/`: the audio engine (Web Audio and AudioWorklets, no React). The Modes' sound design is data in `src/engine/modes/`.
- `src/personalisation/`: the preference model and the IndexedDB store.
- `src/app/`: the React app and the audio lifecycle (autoplay, suspension, device changes, backgrounding).
- `e2e/`: end-to-end suites (Playwright through Node's test runner).
- `docs/`: start with [architecture.md](docs/architecture.md) and [audio-engine.md](docs/audio-engine.md). Decisions are in [docs/adr/](docs/adr/), the state of each feature in [development-status.md](docs/development-status.md), and changes in [CHANGELOG.md](CHANGELOG.md).

Stack: React, TypeScript, Vite, the Web Audio API, IndexedDB and a PWA service worker. Fonts and assets are bundled, so AURA never fetches anything from another origin.
