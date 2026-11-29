---
Status: accepted
---

# Reverb from a procedurally generated impulse response

The space stage's reverb is one `ConvolverNode`. Its impulse response is synthesised in JavaScript when the engine is created, and again when a Soundscape with different space settings loads while the stage is silent. Generation uses the seeded Random source (a fresh `room` fork each time, so the same Seed and settings always build the same room) and the Soundscape's `space` section. No audio files ship.

The IR is stereo noise, mostly independent between channels with a 25% shared component, so it's wide yet loses under 1 dB in mono. It decays exponentially to −60 dB at `reverbSeconds` and darkens as it decays (a one-pole low-pass whose cutoff falls from 2× to 0.2× the damping frequency, so highs die first). A pre-delay, a few soft early reflections and a 40 ms raised-cosine onset come first, and a raised-cosine fade comes at the end. It's capped at 5 s (architecture §11). Each channel is normalised to unit energy, so a send level means the same thing whatever the room size. The return is high-passed at 140 Hz (no low-end mud) and low-passed at the damping frequency.

## Considered options

- **Recorded or pre-rendered IR files**: real rooms sound convincing, but they add asset weight to an offline PWA, can't follow a Soundscape's room size or Seed, and raise licensing questions.
- **Algorithmic reverb from native nodes** (a feedback delay network of `DelayNode`s and filters): no convolution cost, but it needs 8–16 delay lines with their filters and gains to avoid metallic ringing. That's more nodes than the convolver's one, and tuning it by ear is notoriously fiddly.
- **An algorithmic reverb in an AudioWorklet**: full control and cheap per sample, but it's real-time DSP code we would own and test, on the audio thread. Kept as the fallback if convolution proves too expensive on phones (handoff 2's measurements decide).

## Consequences

- Building the IR costs a few milliseconds of main-thread JavaScript, at engine creation and when the room changes (about 480,000 samples at the 5 s cap).
- Changing rooms while sounding waits for silence for now. A live crossfade between two convolvers is audio-engine ticket 09.
- The quality tier (ticket 10) can shorten the IR to reduce convolution cost.
- Amended by [ADR 0020](./0020-algorithmic-room-for-the-reduced-tier.md): the reduced tier now uses the algorithmic reverb in an AudioWorklet (the fallback named above), and the shortened IR remains only where that worklet can't load.
