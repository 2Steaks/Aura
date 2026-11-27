# 10: Intensity, movement and texture controls

**What to build:** Three controls, each set from 0 to 1, that let the listener tune a mode without breaking it. Intensity makes the sound fuller or sparser, movement scales how much it evolves and moves, and texture balances pitched tone against organic texture. Each Mode definition maps these values onto its own ranges, so the controls can never push a mode outside its designed character. They go through the existing set-parameter facade, ready for handoff 5's UI and handoff 4's adjustments. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** ready-for-agent

- [ ] Intensity, movement and texture are accepted through set parameter, smoothed and clamped
- [ ] Each Mode definition declares how the three controls map onto its ranges; defaults live in preset data
- [ ] Test: in every mode, sweeping each control from 0 to 1 stays within that mode's frequency profile and loudness tolerance
- [ ] Test: intensity raises density and level within bounds; movement raises change over time; texture shifts the tone/noise balance
- [ ] Test: a sudden jump in any control is click-free
- [ ] Control values appear in the state snapshot
