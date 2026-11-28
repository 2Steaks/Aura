# 12: Performance measurement and final listening pass

**What to build:** Close out the phase honestly. Measure what each mode costs, do a final critical listening pass across all modes, transitions and the wind-down, and record the final tuned values and current status. Source: `.scratch/sound-design/spec.md`, `instruction.md`.

**Blocked by:** 08, 09, 10, 11

**Status:** ready-for-human (only the listening pass is left)

- [x] Render cost per mode measured and recorded against handoff 1's performance budget; anything over budget raised and fixed or recorded as a known issue
- [x] WAV set rendered: every mode, representative transitions and a sleep wind-down
- [ ] Critical listening pass done; notes and any refinements recorded in the development-status document
- [x] Final tuned values (brightness ranges, loudness target, transition times, wind-down lengths) written into the sound design documents
- [x] Typecheck, lint, tests and production build all pass
- [x] Changelog updated

## Comments

**2026-11-28, everything but the listening pass.**
- **Cost per Mode** (`src/engine/modes/cost.test.ts`). Each flagship runs with its conductor and with Intensity, Texture and Density at 1, over 180 s. All are within architecture §11's budget:

  | Mode | Live nodes (cap 275) | Sounding oscillators (cap 32) | LFOs (cap 16) | Convolvers (cap 1) | Offline render, × real time |
  | --- | --- | --- | --- | --- | --- |
  | Deep Focus | 203 | 20 | 3 | 1 | 12.6 |
  | Creative | 220 | 23 | 3 | 1 | 12.4 |
  | Relax | 214 | 21 | 3 | 1 | 12.6 |
  | Sleep | 209 | 20 | 3 | 1 | 12.4 |

  Render speed is from headless Chromium on the development desktop, 60 s renders, macros at their busiest. It's recorded, not asserted (machine-dependent); the test only requires faster than real time. Transitions peak at 37 oscillators, the audio-engine ticket 09 exception (cap 42). **Audio-thread load on a real phone is not measured.** It's the budget's real target and needs a device (DevTools WebAudio panel), so it stays a known gap alongside audio-engine ticket 10's note.
- **WAV set** (`npm run test:renders`, into the gitignored `renders/`):
  - `deep-focus-seed-1-180s`, `creative-seed-1-180s`, `relax-seed-1-180s`, `sleep-seed-1-180s`;
  - `deep-focus-evolving-seed-1-900s`;
  - `transition-creative-to-sleep-seed-1`, `transition-sleep-to-deep-focus-seed-1`;
  - `sleep-wind-down-seed-1-150s`;
  - the personalisation extremes `preference-<mode>-less/-more`.
- **Final tuned values:** a dated "Tuned values" section in each docs/modes sheet, and "Shared tuned values" in docs/sound-design-language.md.

**Not done: the critical listening pass.** It needs a person with headphones, a phone speaker and a quiet room. Nothing in this phase has been heard. In priority order:
1. Is everything dark or muffled? Centroids are 140–350 Hz, and the engine's materials are darker than every sheet.
2. Does the detuned-pair beating read as shimmer or pulsing (audio-engine ticket 13)? It dominates short-term change in every Mode.
3. Does Sleep at −20 LUFS still feel the quietest? And is it calm enough? Its rate of change equals Deep Focus's.
4. Transitions: late pads, the noise-bed change between brown-heavy and light Modes, the Deep Focus → Creative bump.
5. The wind-down: does it feel like the sound receding, or a fade imposed on it?
6. Deep Focus against Relax: half an octave apart, where the sheets say "about equal".
