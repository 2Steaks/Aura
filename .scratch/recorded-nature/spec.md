# Spec: Nature's sources from recordings

Status: ready-for-agent

Decision: [ADR 0029](../../docs/adr/0029-nature-sources-from-recordings.md).

## Problem

The Nature Soundscape's nine sources are synthesised. The owner likes the Soundscape itself (grid, marker, blend, level) but wants every sound to be a real, high-quality recording that keeps changing as it plays.

## Solution

1. **Engine:** a grid source can be a manifest player for an imported piece (`nature-<source>`) instead of its synthesis. Grid, weights, trims, level, high-pass, hold and release are unchanged.
2. **Delivery:** nature pieces are fetched on demand and cached by the service worker, not precached.
3. **Pieces:** one soundscape-skills piece per source, from Freesound originals (CC0 / CC BY) or the owner's recordings: a bed re-cut every session, and event layers where the place has them. Each is levelled to −22 LUFS soloed, imported as a draft, A/B'd blind against its synthesis, and signed off by the owner.
4. **Switch:** a signed-off source plays its recording in production; its synthesis is deleted.

## What "keeps changing" means, per source

| Source | Bed (re-ordered segments, drift) | Events (pitch, level, pan, timing varied) |
| --- | --- | --- |
| Birds | distant woodland/garden ambience | individual songs and calls from several species |
| Brook | two or three different streams | (none; the bed varies) |
| Rain | steady rain, two intensities, drifting between them | close drips from foliage |
| Leaves | wind in a canopy | dry leaf skitters, a creak now and then |
| Wind | open wind, several takes | gust swells |
| Thunder | distant rumble, rain-free | rolls and far claps, sparse |
| Bonfire | low roar and hiss | crackles and pops, a log settling |
| Crickets | night chorus, two or three places | a near cricket now and then |
| Waves | calm shore, two beaches | a closer break and the wash back |

## Acceptance (each source)

- Soloed at full weight and level: −22 ± 1.5 LUFS; high band ≤ 15%; mono loss ≤ 2 dB; no clicks at joins; never silent (`nature.test.ts` limits).
- An hour of a source has no audible repeat (soundscape-skills' repetition check passes).
- The owner's blind A/B prefers the recording, and the owner signs it off in AURA.
