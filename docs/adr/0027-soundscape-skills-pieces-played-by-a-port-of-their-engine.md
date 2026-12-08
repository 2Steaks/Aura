---
Status: accepted
---

> Amended by [ADR 0030](./0030-aura-only-imports-sound.md): the import reads one package soundscape-skills exports, and asks nothing.

# soundscape-skills pieces, played by a port of their engine

Pieces designed, curated and signed off in the soundscape-skills repo (`../soundscape-skills`) slot into
AURA as they are: the composition manifest is the runtime format, and AURA performs it with a
TypeScript port of that engine's decisions, each manifest layer an independently controlled channel.
Extends [ADR 0024](./0024-designed-soundscapes-compiled-from-a-manifest.md) and
[ADR 0026](./0026-recipes-and-recorded-lanes.md). Spec and tickets: `.scratch/manifest-player/`.

## Context

soundscape-skills turns a request into a manifest, curates real recordings for it, renders it with a
deterministic Python engine and puts every piece through a blind listening test before a person
signs it off. Its pieces are better than AURA's synthesised nature, because they are recordings,
chosen and arranged with care. Its integration note offers three routes: pre-rendered files, a
streaming server, or generation on the device. AURA has no server and must work offline, and
ADR 0024 already turned down rendered files (they loop, weigh hundreds of MB, and are deaf to
volume, the wind-down and battery saver). Flattening a piece into AURA's recorded lanes was
considered and turned down too: lanes can't express the manifest's segment choice, drift,
evolution phases, events or triggers, so the result would resemble the signed-off piece, not be it.

The Python engine makes every decision as a pure function of the manifest seed, a layer id, a label
and an index (`rng_for(seed, layer, "segment", i)`), on an absolute time grid. A port that
reproduces numpy's generator makes the same decisions at the same time.

## Decision

- **The manifest plays as itself.** An imported piece ships its approved manifest, a catalogue
  subset and the audio it uses. `src/engine/manifest/` compiles the manifest's decisions (port of
  `timeline.py`, the continuous and event logic of `engine.py`, and `dist.py`) and schedules them on
  the control clock. Each manifest layer has its own gain, so AURA controls layers independently
  (level, mute, role-aware fades in the wind-down).
- **Decisions match exactly; audio matches by measurement.** numpy's `SeedSequence` and `PCG64` are
  ported bit for bit. soundscape-skills exports a **plan** (every decision for a seed and a time range,
  as JSON); AURA's tests hold the port to it, decision for decision, for every shipped piece. Audio
  can't match sample for sample (32-bit Web Audio, MP3 in transit, the device's rate), so it is held
  close instead: scipy's Butterworth coefficients in `IIRFilterNode`, the same eased equal-power
  crossfades, pan law and gain reference, and an AURA render within 0.5 LU per layer of the Python
  render.
- **The signed-off performance, a new stretch each session.** The manifest's seed is kept (it is what
  was signed off). Variety comes from where playback starts: each session starts at a seeded random
  position on the piece's absolute timeline, which never repeats for an endless piece.
- **Under the music** (amended by [ADR 0028](./0028-a-piece-with-its-own-music-plays-without-the-modes.md):
  a piece with its own composed music plays without the Mode's). A piece plays in its category's Mode, under that Mode's flagship music, as an
  element of a recipe (ADR 0026), beside the recorded and Nature buses and through the master bus
  (limiter, volume, wind-down, battery saver). This keeps the 2026-12-01 decision that nature isn't a
  Soundscape by itself; standalone pieces stay possible later. Acceptance is the Mode's profile with
  Nature's high and presence ceilings (ADR 0024), since recorded rain is broadband.
- **Loudness: one fixed offset.** Pieces are mastered at −24 to −27 LUFS; the import measures AURA's
  render and sets one static gain to the Mode's target. No compression, so the piece keeps its
  internal dynamics.
- **Import is a conversation.** `npm run import-piece -- <manifest>` refuses a manifest that isn't
  `approved` or uses what the port can't play, trims the assets to the regions the piece uses, encodes
  them, carries every licence and credit, and asks the owner for the category, title, description and
  what the icon should look like. The `aura-studio` skill wraps it and draws a new icon in the house
  style when no existing one fits, shown at real size for approval.
- **Sign-off is redone on AURA's render.** A blind, level-matched A/B (soundscape-skills' `abtest`)
  between the Python render and AURA's, then the owner's sign-off of what AURA plays.

## Scope of the first version

Endless pieces with continuous recorded layers: random and sequential order, drift, gain automation
by phase, per-layer high- and low-pass, master filters and tilt, width 1. That covers Rainfall and
Woodland Endless. Refused at import, with the reason: fixed-length pieces, procedural models, events
and triggers, reverb sends, width below 1, binaural output. Each is a later ticket, not a silent drop.

## Consequences

- AURA carries a second generative engine beside its own, and a contract with another repo: the
  manifest schema plus the plan fixtures. A change to the Python engine's decisions fails AURA's
  conformance test until the port follows, so the two can't drift apart unheard.
- Pieces are bigger than ADR 0025's 5 MB stem budget: 600 s of rain at 160 kbps is about 12 MB. A
  piece's budget is 15 MB, precached; 160 kbps stays, since dense rain is where lower rates swirl.
- MP3 encoder delay shifts decoded audio by a few milliseconds. Offsets are computed from the
  catalogue's frame counts at the manifest's rate, never from the decoded buffer, so decisions stay
  exact; the shift is inaudible and covered by the render comparison.
- In Sleep the Mode's guardrail low-pass darkens the piece, as it does everything. The A/B compares
  what AURA will play, so the sign-off covers it.
- Each new approved piece arrives with one import and the owner's ears, no code, unless it uses
  something the port doesn't play yet.
