# 06: Generative director and harmonic pads

**What to build:** The soundscape becomes musical and keeps evolving. A generative director chooses slow chord progressions from the soundscape's harmonic vocabulary, using weighted choices with anti-repetition memory and changes scheduled as long ramps. Harmonic pads play those chords from a capped voice pool. Voice-leading prefers common tones and small moves, voicings respect register-dependent spacing (no low mud), and chord changes cross-fade over many seconds so no switch is ever heard.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Generative director on the audio clock owning chord progression, filter targets and density decisions, all within configured variation ranges
- [ ] Anti-repetition memory for harmonic choices
- [ ] Pad layer implements the layer contract; polyphonic voice pool with a fixed maximum voice count
- [ ] Voice-leading favours common tones and small movements; register-dependent minimum interval spacing
- [ ] Chord changes are long overlapping cross-fades; released voices disconnected promptly
- [ ] State snapshot exposes current harmonic centre and chord
- [ ] Test: pads soloed for several minutes pass peak, click, NaN and spectral checks, including across chord changes
- [ ] Test: harmonic centre/chord in the snapshot changes over a long render and doesn't immediately repeat
- [ ] Test: peak level stays bounded during chord cross-fades
- [ ] Glossary: Generative director, Voice
- [ ] WAV render saved and a listening note added
