# Spec: soundscape-skills pieces in AURA (the manifest player)

Status: ready-for-agent

Decision: [ADR 0027](../../docs/adr/0027-soundscape-skills-pieces-played-by-a-port-of-their-engine.md). Companion work in the other repo: [handoff-soundscape-skills.md](./handoff-soundscape-skills.md).

## Problem

soundscape-skills makes recorded nature pieces that a person has signed off after blind tests. AURA can't play them: its recorded lanes can't express how a manifest chooses, joins and evolves its recordings, and rendered files would loop and ignore AURA's controls. The owner wants a piece designed there to slot into AURA, perform as it was signed off, and have its layers controlled independently.

## Solution

1. soundscape-skills exports a **plan**: every decision its engine makes for a seed and time range (handoff H1).
2. AURA ports numpy's generator and the engine's decision logic to TypeScript, held to the plan by a conformance test.
3. A Web Audio **manifest player** in the engine performs those decisions, one gain per manifest layer, through the master bus.
4. An **import** step brings an approved piece in: refuses what can't play, trims and encodes its audio, carries credits, asks the owner for category, title, description and icon, writes a recipe element.
5. Each piece is levelled, measured against the Python render, A/B tested blind and signed off by the owner on AURA's render.

## Placement

Under the category's flagship music, as a recipe element (`soundscapes/<id>/recipe.json`, a new `piece` field). Standalone pieces can come later.

## Matching

- **Decisions: exact.** Segment choice, offsets (frames at the manifest's rate), sequential steps, contiguity, drift period and points, automation segments, and later event onsets and choices.
- **Audio: measured.** Per-layer integrated loudness within 0.5 LU of the Python render over 10 minutes; band energies (low, mid, presence, high) within 1 dB; no clicks at joins (`audio-assertions.ts`).
- **Session variety:** keep the manifest seed; start at a seeded random position on the absolute timeline.

## First version scope

Endless manifests, continuous recorded layers (random and sequential order) and, since ticket 10, recorded event layers with their triggers and constraints, gain drift, `gain_db` automation by phase (cycles wrap), per-layer `highpass_hz`/`lowpass_hz` (constant), master `highpass_hz`/`lowpass_hz`/`spectral_tilt_db_per_octave`, width 1. Pieces: Rainfall, Woodland Endless.

Refused at import with a reason: `duration.mode: fixed`, procedural sources, `reverb_send > 0`, width < 1, binaural output, time-varying low-pass, EQ bands, status other than `approved`, assets flagged `lossy-preview` (unless `--draft`, which never ships).

## Budgets and limits

- 15 MB per piece, 160 kbps MP3 stereo at 48 kHz, precached.
- Piece audio is never committed: the import writes it to gitignored `public/pieces/`, a committed `files.json` lists it with hashes for the precache, and a deploy uploads it to a volume nginx serves (ticket 11).
- Loudness: one static gain to the Mode's target; the Mode's profile with Nature's high (≤ 15%) and presence (≤ 25%) ceilings.
- Licences: CC0, public domain, CC BY (with a credit in Settings → Credits). Never NC.

## Out of scope (later tickets)

Events and phrase pools (needs numpy's ziggurat normal and exponential), triggers, the procedural IR and reverb sends, width < 1 with ITD, moving sources, binaural, fixed-length pieces, standalone pieces.

## Tickets

`issues/01`–`11`. Order: 01 → 02 → 03 → 04 → 05/06 → 11 → 07 → 08 → 09. Ticket 01 can start now. 02 can start once soundscape-skills' `aura-plan` branch (handoff H1) is merged; 08 waits for the owner's sign-off of Rainfall rev 5 (H2, originals swapped in).
