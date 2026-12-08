---
Status: accepted
---

# AURA only imports sound

Amends [ADR 0024](./0024-designed-soundscapes-compiled-from-a-manifest.md),
[ADR 0026](./0026-recipes-and-recorded-lanes.md) and
[ADR 0027](./0027-soundscape-skills-pieces-played-by-a-port-of-their-engine.md) ("The import").
Mirrors soundscape-skills ADR-031 and ADR-032.

## Context

The owner (2026-12-08): "The whole point of this repo [soundscape-skills] is to be paired with the
Aura app. The Aura app is only meant to ingest what's produced." Making had grown on both sides: an
`aura-studio` skill here routed requests to makers and assembled recipes, `tools/beat-samples/` and
`tools/recorded/` rendered and cut audio, `soundscapes/drafts/` held nature designs, the soundscape
tool checked manifests with the nature-soundscape-designer skill, and the import read
soundscape-skills' working tree, cache and Python engine and asked the owner for words.

## Decision

- **One way in.** A piece arrives as one zip that soundscape-skills' `python -m soundscape aura
  export` writes: the manifest as signed off, lossless recordings, catalogue entries, engine plans, a
  reference render and the `aura` block (category, title, description, icon, slider labels, bed; or
  `kind: nature-source` for a Nature grid source, ADR 0029). `npm run import-piece -- <zip>` is
  deterministic and asks nothing: it refuses with the reason, encodes the recordings to AURA's own
  MP3 chunks, writes the piece's data, its conformance fixtures (the package's plans, listed under
  `packages` in `plans.json`) and its recipe, compiles and levels it, compares AURA's render with
  the package's reference, and runs `npm run verify`. It needs `uv` and `ffmpeg`, not a
  soundscape-skills checkout.
- **Making moved out.** `tools/beat-samples/`, `tools/recorded/` and `soundscapes/drafts/` live in
  soundscape-skills' `tools/aura/` and write their outputs (`public/beats/`, `beat-bank.json`,
  recorded sets) into this checkout. The `aura-studio` skill is that repo's entry skill; this repo has
  no skill for making sound. `npm run soundscape` compiles recipes only and refuses a nature
  designer manifest.
- **The player stays.** The engine's own music (the flagships, Scenes), the beat and the Nature grid
  are AURA's player, not a maker.
- **Fixtures.** `tools/manifest-player/fixtures.sh` still exports the engine port's own test pieces
  (coverage, ocean, events, rainfall, woodland) from soundscape-skills, a development tool for the
  port; it leaves packaged pieces as the import wrote them.

## Consequences

- Words, icons and labels are chosen with the owner in the studio, at sign-off, and travel with the
  piece; a change to any of them, or to the sound, is a new export and import.
- Re-importing gives the same data unless the studio changed the piece. Recordings resampled to
  the manifest's rate come through 24-bit FLAC, so their MP3s can differ in the last bit from an
  earlier direct import (the brook and leaves on 2026-12-08: inaudible; `compare-piece` within
  0.01 LU); `npm run upload-pieces` uploads the new files.
- A package is large (the brook's: 379 MB, whole recordings, lossless). It is a hand-over file,
  never committed in either repo.
