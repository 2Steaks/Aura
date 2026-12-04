# 08: Rainfall, the first piece

**Status:** needs-owner (category, title, description, icon; then the listen)

**Blocked by:** 06, 07, handoff H2 (originals in the catalogue)

The two originals are in soundscape-skills' catalogue since rev 5 (approved 2026-12-04 after ab-008; fs-554674 limited to its first 216 s pass by a curator region).

- [ ] Import into Sleep, title and icon from the owner. Render, level, compare (ticket 07).
- [x] Build the blind A/B with soundscape-skills' `abtest` (Python render vs AURA's piece render, level-matched), hand it to the owner. Then set this ticket `ready-for-human` for the sign-off; record the result in `docs/development-status.md`.

## Comments

**2026-12-04.** Ready but for the owner's part. Rainfall rev 5 is imported as data (`src/engine/manifest/pieces/rain-on-tent-pine-forest/`, 7.8 MB); `npm run compare-piece` puts AURA's player within 0.01 LU and 0.06 dB of soundscape-skills, correlation 0.995 at zero lag (ticket 07). A trial Soundscape in Sleep over the flagship levelled at −21.5 LUFS (target −23.5 to −20.5) and was removed again: its words and icon are the owner's. Suggested: Sleep; icon `rain`; a description from the manifest's brief, e.g. "Steady rain on a canvas tent in a pine wood at night: close patter overhead, a soft hiss all around."

The blind A/B is built: soundscape-skills' `evaluations/listening-tests/ab-010/` (open its `index.html`), four trials of rain as rendered there against AURA's player at the same moments (two joins, steady rain, the cycle seam), lossless and level-matched. It reads AURA's render from `renders/piece-rain-on-tent-pine-forest.wav` (gitignored; `npm run compare-piece -- rain-on-tent-pine-forest` makes it again).

Then, with the owner's answers: `npm run import-piece -- ../soundscape-skills/examples/rainfall/manifest.json --category sleep --title "…" --description "…" --icon rain`, listen in the app for the piece's balance against Sleep's music (`piece.gainDb`), decide what the acceptance and character tests do on a clone without the piece audio (ticket 07's note), `npm run verify`, and upload before the first deploy that ships it.
