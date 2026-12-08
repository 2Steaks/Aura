---
Status: accepted
---

# Nature's sources from recordings, played by the manifest player

Amends [ADR 0021](./0021-literal-nature-sounds-beside-the-soundscape.md) ("synthesised and seeded")
and builds on [ADR 0027](./0027-soundscape-skills-pieces-played-by-a-port-of-their-engine.md).
Spec and tickets: `.scratch/recorded-nature/`.

## Context

The owner likes the Nature Soundscape as it stands (the grid, the marker, the four-way blend, its
level) but not its synthesised sounds: they should be real, high-quality recordings, and they
should keep changing as they play (2026-12-07). ADR 0021 chose synthesis to avoid size, loops and
licensing, and named recordings as the fallback if a source failed the listen. Since then AURA has
gained what that fallback lacked: soundscape-skills curates licensed originals and performs them
from a manifest (random segments with eased crossfades, drift, phases, Poisson events with pitch,
level and pan variation, never the same stretch twice), and AURA's manifest player plays those
decisions exactly, decoding only what is about to sound (manifest-player tickets 04, 10, 12).

## Decision

- **One piece per source.** Each of the nine grid sources becomes its own soundscape-skills piece
  (`nature-<source>`): a bed of long field recordings cut into segments and re-ordered every
  session, plus event layers where the place has them (bird calls, fire pops, thunder rolls, a wave
  breaking close). Curated, rendered, reported and blind-tested there, then imported into AURA.
- **The grid, blend and controls stay.** The Nature bus keeps its weights, Mode trims, level and
  30 Hz high-pass. A recorded source is one manifest player, created with the bus and kept for its
  life, started when the source gains weight and stopped after the same hold when it loses it. It
  resumes where it stopped, so a source the listener comes back to carries on rather than repeats.
- **Each source switches when signed off.** A source plays its recording once its piece is
  imported and the owner has signed it off; until then its synthesis plays, so the grid is never
  silent. A draft import plays in development only (as for every piece). A source's synthesis is
  deleted when its recording ships.
- **Downloaded on demand, then cached** (the owner's call, 2026-12-07). Nature's recordings are
  not precached: the service worker caches each chunk the first time it is fetched (cache first,
  hashed names). A source the listener has never visited is silent offline.
- **The same loudness as before.** Each piece is levelled to the shared nature loudness
  (−22 ± 1.5 LUFS soloed at full weight and level), so the equal-power blend stays balanced, and is
  held to the nature tests' limits (high band, mono loss, no clicks, never silent).
- **Natural peaks, up to AURA's ceiling** (the owner's call, 2026-12-07). Real rain, fire, surf and
  thunder peak 18–40 dB over their own loudness (a big drop by the mic). A Soundscape that plays
  recorded nature may peak up to the −1 dBFS ceiling at its defaults, not 4 dB under it
  (`acceptance.ts`, `RECORDED_NATURE`); loudness, spectrum and the limiter idle at the defaults
  still hold. Takes are chosen so the limiter stays idle: peaks no more than about 18 dB over
  their loudness in every 70 s slice the player plays, regions trimmed where a take has louder
  drops. First the owner kept the old bar (−5 dBFS); of about 90 Freesound rain takes screened,
  one met it, so it was reopened. Limiting the drops away was tried and turned down: on close
  rain a 14 dB ceiling cut more than 1 dB of 17% of the audio and 2 dB of its energy, because
  there the drops are the sound.
- **Levelled in Relax.** Nature plays only in Relax (2026-12-01), whose guardrail and tilt take
  about 2 dB more out of real rain's top end than out of synthesis, so a recorded source is
  calibrated soloed in Relax, not Deep Focus as the synthesised ones were.
- **Click checks skip recordings.** The click detector takes a raindrop by the mic (ten samples
  rising to 20 dB over the rain) for a click; recorded joins are held click-free by the player's
  and the bus's own tests, as for pieces (ADR 0027).
- **High quality means originals.** Only Freesound originals (or the owner's own recordings),
  never lossy previews, CC0 or CC BY, with credits in Settings. Curation needs the owner's Freesound
  API key and a sign-in for the originals.

## Consequences

- Nature grows from code to data: about 4–6 minutes of distinct material per source, 40–60 MB in
  all on R2, fetched source by source. The chunks pass through the upload as other pieces do.
- Memory: one source's player holds about two decoded 70 s slices per layer while it sounds; at
  most four sources sound at once.
- What synthesis gave for free (sample-exact renders from a Seed, no download) goes with it; the
  nature tests move from the generators to the pieces.
- The "Shoreline" problem (synthesised waves cresting 19 dB over their loudness) is re-measured on
  the recording, not assumed.
