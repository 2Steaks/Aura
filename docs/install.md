# Installing and running AURA

AURA is a web app that runs entirely in your browser. There is no server and no account. Once loaded it works offline, and it keeps everything on the device you use it on.

## Run it locally (development)

You need a current Node.js (22 or newer; developed on 26) and npm.

```sh
npm install
npx playwright install chromium   # the tests run in real headless Chromium
npm run dev                       # the app at http://localhost:5173
```

Optional, for the cross-browser end-to-end tests:

```sh
npx playwright install firefox webkit
```

Useful commands (the full list is in `CLAUDE.md`):

| Command | What it does |
| --- | --- |
| `npm run verify` | Typecheck, lint, all unit and render tests, the production build, then the end-to-end suites. This is what "verified" means |
| `npm test` | Unit and offline-render tests once |
| `npm run e2e` | Builds, then runs the end-to-end suites in Chromium, Firefox and WebKit |
| `npm run audit` | The long audit: 10-minute renders on two Seeds, every Mode, plus the performance suite |
| `npm run audition` | Writes each Mode's audition renders and measurements to `renders/` for critical listening |
| `npm run test:renders` | Every test render saved as a 32-bit float WAV in `renders/` |

## Build it

```sh
npm run build      # the production app in dist/
npm run preview    # serves dist/ at http://localhost:4173
```

`dist/` is a static site. Any static host that serves over HTTPS will do. The service worker, and so offline use and installation, needs HTTPS or `localhost`. Fonts and all other assets are bundled, so nothing is fetched from anywhere else.

The beat's recorded hits (`public/beats/`, ADR 0022) are committed. To make them again, install the music-production skill with its `vcsl` and `vcsl_world` banks and follow aura-studio's `tools/aura/beat-samples/compose.py` (it writes into this checkout); building AURA doesn't need it.

For a container host such as Coolify, the `Dockerfile` builds the app and serves it with nginx on port 80 (`nginx.conf`). It always revalidates `sw.js`, `index.html` and the manifest, so a redeploy reaches people at their next visit, and caches the hashed files in `assets/` for good. The host still has to provide HTTPS.

### Pieces' recordings (aura-studio pieces, ADR 0027)

A Soundscape that plays an aura-studio piece needs its recordings, and those are never in git: `npm run import-piece` writes them to `public/pieces/` (gitignored), and they are served from a Cloudflare R2 bucket in production. The app is built with the bucket's public address and precaches every file of every piece it plays from there, so it still plays offline.

Once, in Cloudflare:

1. **R2 → Create bucket**, e.g. `aura-pieces`.
2. The bucket's **Settings → Public access → Custom Domains**: connect a subdomain of a domain on Cloudflare, e.g. `pieces.example.org`. (The `r2.dev` address works for trying it, but it is rate-limited and not meant for production.)
3. The bucket's **Settings → CORS policy**, so the app may fetch from it (the service worker and Web Audio both need CORS):
   ```json
   [
     {
       "AllowedOrigins": ["https://your-aura-host", "http://localhost:5173"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "MaxAgeSeconds": 86400
     }
   ]
   ```
4. On your machine: `npx wrangler login`.

Once, in Coolify: add the environment variable `VITE_PIECES_BASE_URL=https://pieces.example.org` and mark it as a **build variable** (the app is built with it; the `Dockerfile` passes it to the build).

Then every deploy that adds or changes a piece is three steps, in this order:

```sh
AURA_PIECES_BUCKET=aura-pieces npm run upload-pieces                 # 1. upload what the bucket lacks
# 2. deploy as usual (push; Coolify builds)
VITE_PIECES_BASE_URL=https://pieces.example.org AURA_URL=https://your-aura-host \
  npm run upload-pieces -- --check                                   # 3. every file served, with CORS
```

Upload before deploying: the new service worker precaches every piece file, and one it can't fetch stops it installing, so the update would never arrive. `--prune` lists files in the bucket no Soundscape plays any more, and `--prune --yes` deletes them; run it only well after a deploy, once the previous version's service worker has gone. `--local` runs any of these against wrangler's local R2, to try them. Keep the bucket name and domains out of the repo.

Without `VITE_PIECES_BASE_URL` (development, tests, a build anywhere else), the app serves the pieces from its own `public/pieces/`.

The Coloured noise bed for phones (ADR 0031) is generated the same way but from AURA's own engine: `npm run render-bed` renders 900 s, `npm run encode-bed -- deep-focus.soft-noise` chunks it into `public/beds/` (gitignored) and `src/engine/beds/`. `npm run upload-pieces` uploads and checks the bed's chunks alongside the pieces; the service worker caches them the first time they play, never at install. Regenerate both when the Coloured noise design changes.

## Install it as an app

Installing puts AURA on your home screen or dock, opens it without browser chrome, and makes iOS much less likely to clear its data. Open AURA once while online first, so it can store itself for offline use.

### iPhone and iPad (Safari)

1. Open AURA in Safari.
2. Tap the Share button, then **Add to Home Screen**, then **Add**.
3. Open AURA from the Home Screen icon.

Only Safari can install web apps on iOS (other browsers there use Safari's engine but may not offer the option). The Menu shows a short hint until AURA is installed.

### Android (Chrome)

1. Open AURA in Chrome.
2. Open **Menu → Settings → Install AURA** in AURA, or use Chrome's own menu: **Install app** (or **Add to Home screen**).

### Desktop (Chrome, Edge)

Use **Menu → Settings → Install AURA**, or the install icon at the right of the address bar. Safari on macOS 14 and later: **File → Add to Dock**. Firefox on the desktop doesn't install web apps; AURA still works offline in a tab.

## Updates

When a new version has been downloaded, AURA offers it, but only while paused, never mid-session. Accepting it reloads the app. Your data is unaffected (ADR 0017).

## Your data on a new device

Nothing syncs. To move your preferences, favourites and history, use **Menu → Privacy & data → Export my data** on the old device, then **Import from a file** on the new one. An import replaces what is there rather than merging (ADR 0015).
