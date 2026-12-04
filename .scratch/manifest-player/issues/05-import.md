# 05: Import a piece

**Status:** resolved

**Blocked by:** 03

`npm run import-piece -- <path to manifest> [--category --title --description --icon] [--draft]`, in `tools/manifest-player/`.

- [x] Validates with soundscape-skills' validator (`python -m soundscape validate --strict --json`) and refuses: status not `approved`, anything outside the first version's scope (spec), assets flagged `lossy-preview` unless `--draft`. Each refusal names the layer and the reason.
- [x] Reads the audio from soundscape-skills' local cache (`python -m soundscape catalogue fetch` fills it; audio is never in either repo's git, its ADR-027) and checks each file's sha256 against the catalogue.
- [x] Trims each asset to the regions the piece can use (exact frames at the manifest's rate), resamples to it, encodes 160 kbps MP3 into `public/pieces/<id>/<asset>-<hash8>.mp3` (gitignored; the content hash in the name lets nginx cache them for good), and writes the catalogue subset with frame counts and remapped segments beside the manifest in `src/engine/manifest/pieces/<id>/`. Over 15 MB refuses.
- [x] Writes `src/engine/manifest/pieces/<id>/files.json` (committed): every MP3's URL, bytes and sha256. The build precaches from it and ticket 11 uploads against it.
- [x] Carries every licence and credit into `recorded-sets.json` (Settings → Credits); refuses NC.
- [x] Asks, when run in a terminal without the flags: category (from AURA's list), title (≤ 32 characters, unique), description (suggested from the manifest's `brief`, checked against `CLAIM_WORDS`), and what the icon should look like. Offers existing icon names; a new icon is ticket 06.
- [x] Writes or updates `soundscapes/<id>/recipe.json` with a `piece` element and the category's flagship as its bed, then runs `npm run soundscape -- soundscapes/<id>` (compile, render, level).

## Comments

**2026-12-04, done.** `npm run import-piece` (`tools/manifest-player/import-piece.sh`, which runs `import-piece.py` with soundscape-skills' Python so it uses that engine's own resolver, resampling and calibration). Changes from the plan above, each for a reason:

- **Trimmed files keep the original frame numbers.** Each MP3 covers one span of its asset (its usable regions, else the whole recording), and `files.json` records `start_frame`/`end_frame`; the catalogue subset is not remapped. Remapping regions would change `int(start_s × rate)` truncations and with them the decisions; this way the imported data reproduces the plan fixtures exactly (`pieces.test.ts`), and the player offsets into the file by its `start_frame`.
- **Credits live in `files.json`**, not `recorded-sets.json` (whose entries are lanes the app fetches). Settings → Credits shows those of pieces a Soundscape plays, and only those.
- **`calibration_db`**: the Python player's loudness calibration (`stream.calibrate`), applied by the player, so a piece plays at the level it was signed off at (Rainfall +4.7 dB). Ticket 07 sets its balance against the music on top (`piece.gainDb` in the recipe).
- **`--draft` also takes status `review`**, to hear a candidate in AURA before sign-off (spec, item 5); drafts play in development only.
- The preview render (`npm run soundscape`) leaves out the generic click check for Soundscapes with a piece: Rainfall's own source recordings trip it in 38 of 40 ten-second windows (raindrops on canvas). The player's joins are held click-free on test tones (ticket 04).

Imported: Rainfall rev 5 (`src/engine/manifest/pieces/rain-on-tent-pine-forest/`, 7.8 MB, no Soundscape yet: its category, title, description and icon are the owner's, ticket 08). Woodland Endless rev 12 is refused, 30.3 MB against the 15 MB budget (ticket 12). A trial Rainfall Soundscape (Sleep, flagship bed) compiled, rendered and levelled at −21.5 LUFS within Sleep's −23.5 to −20.5, then was removed.
