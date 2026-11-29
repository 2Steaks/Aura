---
Status: accepted
---

# Rhythm lives in one Layer: the Pulse

AURA gains a beat. A sixth Layer, the **Pulse**, plays a steady, soft rhythm in one of several Styles. It is the only place in the engine allowed to be rhythmic. Everything else keeps the sound design language's rule: no pulse, no loops, nothing triggered on a grid.

## Context

The sound design language ruled out rhythm entirely ("no rhythmic pulse", `docs/sound-design-language.md`). On 2026-11-29, comparing AURA with Endel, the owner asked for beats, in several configurable kinds, and for a busier soundscape for restless attention that uses them. A beat is the opposite of most of AURA's rules: it is periodic, it is made of transients, and it is foreground by nature. Folding it into the existing Layers would weaken every one of those rules at once.

## Decision

- **One Layer owns rhythm.** `src/engine/layers/pulse.ts`, registered like any other Layer. No other Layer, Scene or director decision may become rhythmic; the existing periodicity checks keep applying to them.
- **Styles are data.** Each Style is a pattern of synthesised voices (no samples, ADR 0010) and a tempo range. The first three:
  - **Heartbeat**: a soft, low double thump, 52–72 BPM.
  - **Soft pulse**: a rounded tone on the Session's root and fifth, 60–90 BPM.
  - **Minimal**: a soft kick with quiet shaker and tick, 100–124 BPM.
- **Parameters**: `style` (which Style, from the next beat), `tempo` (0–1 through the Style's own range, so switching Style never leaves a tempo out of character), and `brightness`.
- **Off unless asked for.** A Layer definition may now declare its default level and default sends. The Pulse defaults to level 0 and a delay send of 0: every existing Preset sounds exactly as before, and the space stage's long, non-tempo delay never smears the rhythm. Its reverb send is low, so the beat stays close while the bed stays far.
- **Timing**: beats sit on a grid anchored at the Bloom's start and are scheduled on the audio clock up to a horizon ahead (ADR 0007). A tempo or Style change re-plans the beats not yet begun from the last one already started, so a change is heard within one beat, never as a stumble.
- **Steady, not mechanical**: the tempo holds exactly (a drifting beat sounds wrong), but each hit's level and tone vary within small designed ranges, drawn per beat from the Layer's seeded stream, so no bar repeats sample for sample.
- **No claims.** Styles are described by how they sound. Nothing says a beat does anything to the listener (`CLAIM_WORDS`, `src/app/copy.ts`).

## Consequences

- The "no rhythmic pulse" rule now reads "no rhythmic pulse outside the Pulse Layer".
- Periodicity, loop and acceptance checks must measure a Preset with its Pulse silenced, then check the Pulse on its own terms: on time, click-free, inside its level and spectrum.
- A Preset that uses a beat must be levelled with it, and its beat level sits under the bed, not on top.
- Binaural ("headphone") beats are not rhythmic and are a separate, later decision.

## Alternatives considered

- **Rhythmic texture events from the director**: the director's whole design is irregular timing (`jitteredIntervals`). Making it periodic for some cues would blur the rule everywhere.
- **Amplitude modulation of the bed**: a tremolo on everything. The sound turns into a pulse rather than carrying one, and it can't be configured into kinds of beat. The owner ruled out Brain.fm-style modulation on 2026-11-28.
- **Recorded drum samples**: a better kick for less work, but ADR 0010 keeps AURA procedural and offline-small, and samples repeat exactly.
