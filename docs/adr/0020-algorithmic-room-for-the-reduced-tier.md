---
Status: accepted
---

# An algorithmic room for the reduced tier, on by default on phones

The reduced quality tier replaces the convolver with an algorithmic reverb, a feedback delay network running in an AudioWorklet (`src/engine/space/feedback-delay-reverb.ts`, `reverb-processor.ts`). Each reduced-tier pad voice also pans its oscillator pair through one panner instead of two. Battery saver, which selects the reduced tier, now starts on for phones and tablets. The full tier and the convolver (ADR 0006) are unchanged, and the convolver stays the reduced tier's fallback where the worklet can't load (ADR 0008). This amends ADR 0006, which kept "an algorithmic reverb in an AudioWorklet" as the fallback if convolution proved too expensive on phones.

## Context

AURA served from a VPS broke up on the owner's phone. The audio is synthesised on the device (the server only serves files), so the question was what the device can't keep up with. A look at how other soundscape apps manage phones (`docs/research/mobile-audio-processing.md`) showed the smooth ones do the expensive work ahead of time, Endel with pre-rendered stems. Pre-rendering was the owner's first choice, but a profile of the live graph (60 s offline renders in Chromium, configurations interleaved, best of four) changed the picture:

| Configuration | Share of one desktop core |
| --- | --- |
| Full tier | 9.0% |
| Full tier, convolver removed | 6.1% (the convolver is ~38% of the cost) |
| Reduced tier as it was (2.5 s convolver, paired panners) | 7.7% |
| Reduced tier, algorithmic room | 6.8% |
| Reduced tier, algorithmic room and one panner per pad voice | **6.5%** |

The oscillators themselves are cheap. The single largest cost is convolution, so pre-rendered pads would only have paid off with the reverb baked into every Layer that uses it: megabytes per Mode to download, tens of megabytes of decoded audio in memory, fixed voicings in place of the director's voice-leading, and the Space macro inert on phones. The algorithmic room goes after the same cost with none of that.

Within the reduced tier the remaining cost is spread: organic noise ~30% (its JavaScript generator alone is ~1.2% of a core), pads ~17%, foundation ~13%, master bus, space stage and modulation together ~28%.

## Decision

- **Algorithmic room** (reduced tier, when its worklet loads): stereo pre-delay, four series all-passes per channel for a soft, dense onset, eight delay lines with a slow sub-millisecond wander against metallic ringing, a one-pole low-pass in each loop so highs die first, an 8 × 8 Hadamard feedback matrix, and two orthogonal output taps cross-blended to the convolver tail's L/R correlation (0.25). The first pass keeps left → left and right → right, as the convolver does. Its cost doesn't grow with the decay, so the reduced tier keeps the Soundscape's full room length instead of the old 2.5 s cap.
- **Level matched to the convolver**: the output gain gives each input channel's impulse response unit energy across both outputs (measured on the main thread when a room is applied, from the first 0.6 s plus the tail extrapolated from its decay rate, about 8 ms), so a send level means the same thing in either room, however correlated the input is.
- **Swapped at silence**: like any room change (ADR 0006), the switch between convolver and algorithmic room waits for the next start after silence. Only one room is ever fed.
- **One panner per reduced-tier pad voice**: the pair shares a panner at the voice's place, from the next new voice on.
- **Phones default to Battery saver**: `defaultBatterySaver(platform)` is true for iOS and Android; a stored choice wins.

## Considered options

- **Pre-rendered stems with the reverb baked in (the Endel model)**: the largest saving, but at the costs listed above, and every Mode would exist twice. Kept as the next step if the reduced tier still breaks up on a real phone.
- **Server-side generation and streaming (the Mubert model)**: breaks offline use and needs an engine running per listener. Rejected.
- **A shorter convolver IR only**: what the reduced tier already did; it saved less (7.7% against 6.5%) and made the room audibly shorter.
- **Native-node FDN (DelayNodes and filters)**: no worklet, but 8–16 lines with their filters and gains, more nodes than the worklet's one, and no sub-millisecond read wander without more nodes. Rejected.

## Consequences

- The reduced tier is about 28% cheaper than the full tier (15% cheaper than before), sounds closer to it (full room length; integrated loudness within 0.5 LU of the full tier on Seed 1, previously 0.9 LU quieter), and is a little narrower in the pads.
- The engine snapshot reports `reverb: 'convolution' | 'algorithmic'`.
- `loadEngineWorklets` loads two modules; the precache picks the new one up as a built file.
- **Not yet known**: whether this is enough on the owner's phone. Even the full tier is under 10% of a desktop core, which a recent phone core should manage, so Safari's audio thread or the visualisation competing for it may matter as much as raw cost. That needs the device; nothing here claims the phone now plays cleanly.
- **Listening PENDING**: compare `renders/reduced-tier-algorithmic-room-seed-1-120s.wav` with `renders/full-tier-seed-1-120s.wav` (`npm run test:renders`): the room's colour and onset against the convolver's, any metallic ringing on sustained pads, and the narrower pad image.
