# 05: Import a piece

**Status:** ready-for-agent

**Blocked by:** 03

`npm run import-piece -- <path to manifest> [--category --title --description --icon] [--draft]`, in `tools/manifest-player/`.

- [ ] Validates with soundscape-skills' validator (`python -m soundscape validate --strict --json`) and refuses: status not `approved`, anything outside the first version's scope (spec), assets flagged `lossy-preview` unless `--draft`. Each refusal names the layer and the reason.
- [ ] Trims each asset to the regions the piece can use (exact frames at the manifest's rate), resamples to it, encodes 160 kbps MP3 into `public/recorded/<piece>/`, and writes the catalogue subset with frame counts and remapped segments beside the manifest in `src/engine/manifest/pieces/<id>/`. Over 15 MB refuses.
- [ ] Carries every licence and credit into `recorded-sets.json` (Settings → Credits); refuses NC.
- [ ] Asks, when run in a terminal without the flags: category (from AURA's list), title (≤ 32 characters, unique), description (suggested from the manifest's `brief`, checked against `CLAIM_WORDS`), and what the icon should look like. Offers existing icon names; a new icon is ticket 06.
- [ ] Writes or updates `soundscapes/<id>/recipe.json` with a `piece` element and the category's flagship as its bed, then runs `npm run soundscape -- soundscapes/<id>` (compile, render, level).
