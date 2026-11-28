# 08: Macros, gain staging and spectral guardrails

**What to build:** The listener can shape the whole soundscape with six high-level macros (intensity, brightness, movement, density, space, texture balance) that glide over a few seconds and map to many layer and modulation parameters internally. The full mix is gain-staged so the master limiter stays mostly inactive. Master spectral guardrails (high-pass, gentle high-cut) and capped filter resonance mean no setting produces harsh, boomy or whistling output. The engine holds up under abuse.

**Blocked by:** 04, 05, 06, 07

**Status:** resolved (implemented, numeric inspection done; listening pass PENDING)

- [x] Six macros exposed as facade parameters with documented ranges, mapped internally across layers, modulation and space stage
- [x] Macro changes smoothed over a few seconds
- [x] Documented nominal level per layer; summed nominal mix leaves headroom before the limiter
- [x] Gentle master high-shelf/low-pass guardrail; Q capped per filter type (the 25 Hz sub-sonic high-pass already exists on the master bus, built in the foundation; revisit its cutoff only if the drone needs it)
- [x] Demo view gains macro sliders
- [x] Test: instant large macro changes produce no discontinuity
- [x] Test: all layers and macros at maximum, output never exceeds the limiter ceiling and never produces NaN
- [x] Test: rapid repeated parameter changes stay click-free and bounded
- [x] Test: default soundscape at nominal settings keeps high-band and sub-band energy within guardrail limits and shows no resonance peak
- [x] Glossary: Macro

## Comments

**2026-11-28, implemented.**

- **Macros.** `engine.setMacro(id, 0–1)`, with 0.5 neutral. A separate facade method rather than `<layer>.<param>` ids, so the Parameter records (and the conductor that ramps them) stay Layer-only. Each macro glides over 4 s and acts on top of Layer levels and Parameters, never by writing them:
  - intensity and texture: per-Layer gains;
  - space: one gain per send bus;
  - brightness: an offset composed onto each brightness Parameter;
  - movement: a depth gain on each shared modulation source;
  - density: the director's chord density and event rate.
- **Reach is Soundscape data.** `soundscape.macros`, bounded by `SOUNDSCAPE_BOUNDS.macros`, so a Mode narrows its own macros. That is how the sound-design spec's mode-relative macros are meant to be built on top of these.
- **Movement finding.** The first version scaled the Layers' movement Parameters. Measured: the tonal Layers' movement also sets their beat rate, so lower values swell more deeply, and 0 phase-locks the pairs up to 4 dB louder. Movement now scales the routes only: monotonic, and leaves loudness alone. The Parameter issue is recorded under Open investigation in the development status.
- **Gain staging.** Measured each Layer and the mix, and set the master trim to +4 dB: the neutral mix sits at −18.5 to −21.3 LUFS with peaks of −7.5 to −9.6 dBFS. Everything at maximum is about 10 LU louder, held at −1.3 dBFS by the limiter and backstop.
- **Guardrails.** A guardrail low-pass (1.5× high-cut) and a relative tilt shelf on the master; existing Q caps proven for every filter. The 25 Hz high-pass was left as it was: the drone's sub content (13.7% below 60 Hz soloed, 1.8–4.5% of the mix) doesn't need it moved.
- **Node cap.** 250 → 275 (220 live, at most 255 with texture events).
- Numbers are in the development status, "Macros, gain staging and guardrails findings".
- **Listening PENDING:** renders `macros-jump-seed-1`, `everything-max-seed-1`.
