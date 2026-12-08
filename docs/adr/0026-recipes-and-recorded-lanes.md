---
Status: accepted
---

> Amended by [ADR 0030](./0030-aura-only-imports-sound.md): the makers, their tools and the `aura-studio` skill moved to aura-studio; recipes arrive with imported pieces.
>
> Amended by [ADR 0032](./0032-recipes-are-the-source.md): the app reads recipes directly; the soundscape tool compiles in memory and writes no file.

# Recipes and recorded lanes: one route from any request to the app

AURA had two authoring paths that didn't meet: nature scenes compiled from a manifest (ADR 0024),
and recorded music cut by hand-written tools and wired into `catalogue.ts` by hand (ADR 0025). A
request like "a gentle techno beat with popping noises, a real drum and whale sounds behind it" needs
both, plus the beat, plus recordings found online or supplied by the owner. This joins them.

## Decision

- **A recipe is the one source for a designed Soundscape.** `soundscapes/<id>/recipe.json` holds the
  identity (category, title, icon, description), a bed (silent, or the category's flagship with Layer
  levels and texture changed), a beat (the Pulse: Style, tempo in BPM, kit, level), a Nature scene (a
  nature-soundscape-designer manifest beside it), recorded lanes and controls. The soundscape tool
  (`npm run soundscape -- soundscapes/<id>`) compiles it into the `*.aura.json` the app finds by
  itself (ADR 0024's file, extended; old nature-only files stay valid), renders it with its recordings,
  and levels it. A test holds every compiled file to its recipe.
- **Recorded lanes, any number per Soundscape.** ADR 0025's player becomes `recorded-bus.ts`: a
  `sequence` lane re-orders phrases or bed clips (as before), and a new `events` lane scatters
  one-shots as a Poisson process within a rate range, each with its own pitch (playback rate), level
  and pan, none again within the last three, at most a few at once. Sets live in
  `public/recorded/<set>/` and `recorded-sets.json`, with their kind, key, licence and credit.
- **Acceptance by what plays.** A recipe with the flagship's music is held to its Mode's profile and
  keeps its Scenes; one without is held to nature's (ADR 0024) and has none.
- **Pulse kits are data.** The kit list and each set's levelling gain move from code into
  `beat-bank.json`; a new kit (the music-production skill's CC0 real drum kit, say) is a spec through
  `tools/beat-samples/`, and the level test, which now runs every kit, says what gain levels it.
- **Recordings in, from anywhere legal.** `tools/recorded/ingest.py` turns the owner's recordings or
  found ones into beds, phrases or one-shots: analysed at 8 kHz, cut at full quality, optionally split
  into harmonic or percussive layers (median-filtered STFT) or bands, with new versions (pitch, dark,
  reverse, granular), a preview and a report for the owner's ears first. `oneshots.py` makes one-shot
  sets with the music-production skill. All write through `audiolib.write_set`: RMS-matched,
  peak-normalised, MP3, the 5 MB budget, and only CC0, public domain, CC BY or own recordings.
- **Credits.** A CC BY set must carry a credit line; Settings → Credits lists them (tested).
- **One skill conducts it.** `.claude/skills/aura-studio` (replacing `aura-soundscape`) decomposes a
  request, routes each element to the right maker with AURA's constraints, assembles the recipe and
  runs the loop with the owner's ears.

## Consequences

- One request can now mix a beat, a place, music and recordings; each element still meets the same
  limits (loudness, headroom, profile, budget, words) as the curated Soundscapes.
- Evening keeps its sound but plays from a lane (its phrase order for a Seed is not the one it had).
- Still not playable: vocals, loops locked to the Pulse's tempo, sounds that answer each other,
  scenes that change over the hour. The skill says so and offers the nearest.
- The real drum kit and a techno Style are routes, not yet built: the first needs the `rusty` bank
  (513 MB) fetched, the second an ADR-sized change to the Pulse (the skill's `extending.md`).
