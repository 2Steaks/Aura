---
Status: accepted
---

# Personalisation is bounded by each Mode's designed ranges

The engine receives personalisation only as a typed preference bias: per dimension, a lean from −1 to +1. It applies the bias as a shift of the listener's macro position, scaled by the active Soundscape's `personalisation.maxShift` for that dimension (at most half a macro's travel). The macros then map onto the Mode's own narrowed reach, through their usual slow glides.

## Context

`instruction.md` puts the quality of the designed sound first: four exceptional Modes beat maximum adaptability. Personalisation must refine a Mode, never redesign it: no amount of feedback may push Sleep bright and restless, remove a Mode's variation, or step the sound audibly.

## Decision

- **The Mode declares its limits as data.** Each Preset's Soundscape carries `personalisation.maxShift` per dimension (sound design sets them; Sleep can keep movement and brightness close). They are validated, and capped engine-wide at 0.5.
- **The bias rides the macros.** It's added to the macro position, so it reaches only as far as the Mode's macro reach allows, glides over the macro smoothing time, and composes with the listener's own macro settings.
- **The engine knows nothing of how a bias was learned.** Ratings, sessions and storage stay in the personalisation module.
- **Zero bias is the designed sound**, sample for sample (tested).

## Consequences

- Tightening a Mode's personalisation is a data change in its Preset, not an engine change.
- Personalisation's audible effect is bounded twice: by the Mode's cap, and by its macro reach.
- The listener's own macro controls and the learned bias add up. A listener who already set movement low gets little further change from a "less movement" preference, which is the intended behaviour: both are clamped to the macro's travel.

## Alternatives considered

- **Mapping preferences straight onto Layer Parameters**: would fight the conductor and the macros, and bypass each Mode's narrowed ranges.
- **Caps in the personalisation module**: the module would need to know each Mode's sound design, and the engine could no longer guarantee the bounds.
