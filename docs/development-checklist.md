# AURA development checklist

"Verified" means one thing in this project: every applicable item below was done and passed. A feature isn't done because its UI exists, and audio isn't done because its tests pass. Run this after every change, before committing, and before claiming anything works.

The exact commands live in `CLAUDE.md` once the scaffold (ticket 02) creates them. This document says *what* must pass and *why*. CLAUDE.md says *how*.

## 1. Automated checks: every change

- [ ] **Typecheck** passes (strict, no implicit any). No new `@ts-ignore` or `@ts-expect-error` without a comment explaining why.
- [ ] **Lint** passes, including the engine-boundary rule (no React/DOM imports inside `src/engine/`). Don't disable rules to get to green.
- [ ] **Tests** pass in real Chromium (Vitest browser mode). No skipped tests or weakened assertions unless the change explicitly justifies it, and the justification is recorded in the development-status document.
- [ ] **Production build** succeeds.
- [ ] The single **verify** command (typecheck + lint + tests + build) passes end to end. This is the command whose result you report.

## 2. Audio changes: additionally

Any change that can alter what comes out of the speakers: a layer, a parameter range, smoothing, the master bus, mode data, the random source, or the control clock.

**Automated**
- [ ] The render-harness tests for the affected area pass: peak ceiling, no discontinuities, no NaN/Inf/denormals, no unintended silence, spectral balance within the expected profile.
- [ ] Any new parameter has a safe range, a default, a smoothing time, and tests for clamping and click-free jumps.
- [ ] The fixed-seed determinism test still passes. If a render changed on purpose, say so in the commit message.
- [ ] For new or heavier DSP: node, voice and worklet counts are still within the [performance budget](./architecture.md#11-performance-budget).

**Critical listening pass**

Automated checks find defects. They can't tell whether something sounds good. A listening pass is required for every audio change, and its result is noted in the development-status listening log.

- [ ] Render a WAV of the change from the harness (fixed seed, same render the tests checked) **and** listen live in the browser.
- [ ] Listen at a **low, realistic level**, the level you would actually leave AURA on. Problems that hide at high volume show up here, and so does the "is anything happening?" problem.
- [ ] Listen on **headphones** and on a **phone or laptop speaker**. Check the phone speaker in **mono**: do the deep layers still read, does anything disappear?
- [ ] Duration: **at least 5 minutes** for a small change; **at least 30 minutes** for a new layer, a mode change or anything that affects slow evolution. Loops and fatigue only show up over time.
- [ ] Listen specifically for:
  - clicks, pops, zipper noise while moving controls;
  - abrupt level or timbre changes;
  - anything that sounds like a loop or a recognisable repeating gesture;
  - harshness or sibilance in the highs, honky or resonant mid peaks, boomy or pressurised lows;
  - one element pulling attention: a texture that's too literal, a pitch that's too prominent;
  - stereo movement that's seasick or collapses in mono;
  - ear fatigue at the end of the session compared with the start.
- [ ] Record in the development-status listening log: date, what changed, the seed, the devices used, the duration, what you heard, and what you'll do about it.

## 3. Behaviour changes in the UI or lifecycle: additionally

- [ ] Exercised in a real browser, not only in tests. Start, stop, and change every touched control **during playback** and listen for artefacts.
- [ ] Lifecycle-related changes checked on iOS Safari where possible. If they couldn't be, say so in the status document rather than implying they work.
- [ ] No new network requests at runtime (check the network panel).

## 4. Documentation: every change

- [ ] `CHANGELOG.md` updated under *Unreleased* for anything the listener or developer would notice.
- [ ] `docs/development-status.md` updated: what changed state, what evidence verifies it, and any new known limitation.
- [ ] `GLOSSARY.md` updated if a new domain term appeared; ADR added if the change is hard to reverse, surprising, and the result of a real trade-off.
- [ ] `CLAUDE.md` commands updated if a script changed.
- [ ] No scientific or cognitive-benefit claims anywhere in docs, UI copy or commit messages. AURA's sounds are described by what they sound like, never by what they supposedly do to the listener.

## 5. Before reporting "done"

- [ ] Say exactly what was verified and how: which tests, which listening pass, which browser and device.
- [ ] Say what was **not** verified. An honest "not tested on iOS" beats an implied pass.
