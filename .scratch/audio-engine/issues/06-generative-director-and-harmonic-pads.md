# 06: Generative director and harmonic pads

**What to build:** The soundscape becomes musical and keeps evolving. A generative director chooses slow chord progressions from the soundscape's harmonic vocabulary, using weighted choices with anti-repetition memory and changes scheduled as long ramps. Harmonic pads play those chords from a capped voice pool. Voice-leading prefers common tones and small moves, voicings respect register-dependent spacing (no low mud), and chord changes cross-fade over many seconds so no switch is ever heard.

**Blocked by:** 03

**Status:** resolved

- [x] Generative director on the audio clock owning chord progression, filter targets and density decisions, all within configured variation ranges
- [x] Anti-repetition memory for harmonic choices
- [x] Pad layer implements the layer contract; polyphonic voice pool with a fixed maximum voice count
- [x] Voice-leading favours common tones and small movements; register-dependent minimum interval spacing
- [x] Chord changes are long overlapping cross-fades; released voices disconnected promptly
- [x] State snapshot exposes current harmonic centre and chord
- [x] Test: pads soloed for several minutes pass peak, click, NaN and spectral checks, including across chord changes
- [x] Test: harmonic centre/chord in the snapshot changes over a long render and doesn't immediately repeat
- [x] Test: peak level stays bounded during chord cross-fades
- [x] Glossary: Generative director, Voice
- [x] WAV render saved and a listening note added (numeric note; the human listening pass is still PENDING)

## Comments

**2026-11-27, resolved.** Director and voicing in `src/engine/director/`; pads rewritten as a 10-voice pool in `layers/harmonic-pad.ts`. The snapshot gains `harmony.chord`. Filter targets remain the modulation bank's brightness walk. The director owns chord, timing and density. Fixed along the way: spacing rules too strict, the tone-dropping order, a cross-fade dip when the pool was short, voices outliving a released Bloom, a control-clock suspend race, and Mode selection before Start gliding levels.

Open, recorded in the development status:
- a −93 dBFS reproducibility difference under the loaded full suite (cause not found; that test bounded at −80 dBFS);
- the room roughly doubles the pads' level movement (7.4 dB over 6 minutes soloed), to be judged by ear.
