# 11: Piece audio is uploaded on deploy, not committed

**Status:** resolved; moved to Cloudflare R2 on 2026-12-05 (the bucket, its domain and CORS are the owner's steps)

**Blocked by:** 05

Piece audio never goes into git (soundscape-skills ADR-027; the owner's call, 2026-12-04). The import encodes it into gitignored `public/pieces/`, and a deploy uploads it to the host beside the built app. Coolify builds the image from git, so the image never contains piece audio: nginx serves it from a persistent volume.

- [x] `.gitignore` and `.dockerignore` list `public/pieces/`, so a local image build matches Coolify's.
- [ ] Coolify: a persistent volume mounted at `/usr/share/nginx/html/pieces`. `nginx.conf`: `location /pieces/` with `Cache-Control: public, max-age=31536000, immutable` (names carry the content hash).
- [x] Precache from the committed lists, not from `dist/`: `vite.config.ts` reads every `src/engine/manifest/pieces/*/files.json` into `workbox.additionalManifestEntries` (`{ url, revision: sha256 }`) and keeps `pieces/**` out of `globPatterns`. A build is then the same with or without the audio on disk.
- [x] `npm run upload-pieces`: checks every file in every `files.json` is in `public/pieces/` with its sha256, then copies what the host lacks to the volume (`AURA_PIECES_TARGET`, an rsync-over-SSH destination such as `user@host:/data/aura-pieces/`; never in the repo). It never deletes a file an installed service worker might still precache: removing old pieces is a separate `--prune` that keeps the files of the last deployed build.
- [x] Order: upload first, then deploy. A service worker whose precache list has a missing file fails to install, so the update would never arrive. `upload-pieces --check` (HEAD each URL on the live host) runs after a deploy, and `docs/install.md` gives both steps.
- [x] Development and e2e: `npm run dev` serves `public/pieces/` as usual. A piece whose files aren't on disk is left out of the menu with a console note, so a clone without the audio still builds, tests and runs.

Access: the owner reaches the Coolify host's volume over SSH, so the upload uses rsync (confirmed 2026-12-04).

## Comments

**2026-12-04, done but for the Coolify volume** (a setting in Coolify, the owner's; `docs/install.md` gives it). `nginx.conf` serves `/pieces/` immutable and answers a missing file with 404, never the app shell (the worker must not precache HTML as audio). `vite.config.ts` precaches the pieces **a designed Soundscape plays** (not every imported one: Rainfall's data alone adds nothing), from their `files.json`, and copies only those files into `dist/pieces/`; `AURA_PIECES_ON_DISK=1` (set by the e2e build) precaches only files on disk. `npm run upload-pieces` (`tools/manifest-player/upload-pieces.ts`): verifies hashes, rsyncs with `--ignore-existing`; `--check` HEADs each file on `AURA_URL`; `--prune [--yes]`. Tested against a local folder as the target and `vite preview` as the site, with a temporary Soundscape playing Rainfall: upload, a second upload (nothing to copy), prune of a stale file, check, precache list. Not run against the real host.

Not done: leaving a piece whose files are missing out of the menu in development. With the e2e precache restricted to files on disk and the player silent until its recordings load, a clone without the audio builds, tests and runs; the Soundscape just plays without its piece. Worth revisiting when the first piece ships (ticket 08).

**2026-12-05, on Cloudflare R2 instead of a volume** (the owner's call). The app fetches piece files from `VITE_PIECES_BASE_URL` (the bucket's public domain, a Coolify build variable passed through the `Dockerfile`), else from its own `public/pieces/`; the build precaches them at that address; nothing is copied into `dist/` when it is set; the e2e build always serves them itself (the suites allow no external requests). `nginx.conf` no longer has a `/pieces/` location, and no Coolify volume is needed. `npm run upload-pieces` uploads with `wrangler` (`AURA_PIECES_BUCKET`, immutable cache headers, `pieces/index.json` as the bucket's own list since wrangler can't list), `--check` HEADs each file with the app's origin to catch a missing CORS rule, `--prune [--yes]` reads the list, `--local` uses wrangler's local R2. Tested with `--local` (upload, nothing new on a second run, prune) and with builds with and without the base URL. Not run against a real bucket. Setup: `docs/install.md`.
