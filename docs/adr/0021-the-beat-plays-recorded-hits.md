---
Status: accepted
---

# The beat plays recorded hits

The Pulse Layer (ADR 0019) now plays recorded one-shots instead of synthesising its hits: a muted frame drum for Heartbeat, a marimba for Soft pulse, a cajon, shaker and claves for Minimal, and in Deep Focus a soft TR-808-style drum machine. The rhythm stays generated: the grid, the tempo, which hits sound on which bar, each hit's level, place and a little playback-rate variation are all still decided live by the Pulse. Only the sound of each hit is a file. This amends ADR 0019 ("no samples") and ADR 0010 for the Pulse alone; every other Layer stays procedural.

## Context

On 2026-11-30 the owner compared each Style as AURA synthesised it with two recorded versions, loudness-matched at −23 LUFS on a private page (rendered with the music-production skill). Their verdict: "recorded sounds amazing, 808 is also great for deep work". They kept three Styles (frame drum, marimba, cajon kit) and chose the drum machine for Deep Focus.

A beat is where synthesis was weakest: a sine gliding down is a plausible kick, but not a hand on a drum. It is also where samples cost least. A hit is under two seconds, the rhythm around it is generated, so a recorded hit doesn't make the beat loop, and 52 hits are 1.2 MB.

## Decision

- **Made with the music-production skill**, reproducibly: `tools/beat-samples/compose.py` writes a project that plays every hit alone at three strengths (the marimba at two, in whole tones from E3 to F♯5), the skill renders it, and `tools/beat-samples/slice.py` cuts the stems into one MP3 per hit in `public/beats/` and writes the manifest `src/engine/pulse/beat-bank.json`. Each hit starts 2 ms before its onset, ends where it falls 60 dB under its peak, fades to exact silence, then has 20 ms of silence (for MP3's coding noise to die away in), and is normalised to −1 dBFS.
- **Sources and licences**: the frame drum, cajon, shaker and claves are the VCSL world percussion kit, the marimba the VCSL marimba (both CC0 1.0, Versilian Studios, through the skill's pinned, hash-checked `vcsl_world` and `vcsl` banks); the drum machine is the skill's own TR-808-style synthesis (MIT). No credit is required; this record keeps the provenance.
- **Two kits**, a Pulse Parameter `kit` (`acoustic`, `machine`) set by sound design, not by the listener: Deep Focus's Soundscapes set `machine`, the others keep `acoustic`. The tone is the marimba in both.
- **The engine fetches nothing** (architecture §2): the app loads and decodes the files on the live context in the background, 1.5 s after an engine is made so decoding never competes with the sound starting, and hands the bank to each engine (`engine.setBeatSamples`). Until the bank arrives, or for a hit that failed to load, the Pulse synthesises as before. The snapshot says which (`beatSamples`). The files are precached, so the beat plays offline.
- **Playing a hit**: the strength recorded nearest the hit's level; for the tone, the marimba note nearest the wanted pitch, retuned by playback rate (at most a semitone); for the drums, ±1.5% playback rate so repeats never match, and the heartbeat's second thump 3% lower. Each hit starts at its decoded onset, found again at load because MP3 decoders may pad the front differently.
- **Level matched to the synthesised beat**: a gain per voice and kit (`SAMPLE_GAIN`), measured so each Style plays at the synthesised Style's integrated loudness (within 0.1 LU on Seed 1; tested within 1 LU).

## Consequences

- The beat sounds like instruments instead of oscillators, and costs less on a phone: a buffer playing back, no oscillator glide or noise filter per hit.
- 1.2 MB more to download and precache.
- Changing a hit's sound means running the tools again, not editing code. The skill and its banks must be installed for that (`docs/install.md` names them); building and running AURA doesn't need them.
- The timing checks differ by source: synthesised hits are found by onset detection; recorded ones ring into the next (an 808 kick for ~1.2 s), so their test checks where each is scheduled and that it starts at its onset.
- **Listening PENDING**: the owner heard the comparison clips, not the hits as the engine plays them under a soundscape. `npm run test:renders` writes `renders/pulse-<style>-recorded-kit-<0|1>-seed-1-16s.wav`.
