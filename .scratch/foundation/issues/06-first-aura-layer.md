# 06: The first real AURA layer

**What to build:** The first sound that genuinely sounds like AURA: a soft, warm, slowly drifting harmonic layer built on the layer contract. It replaces the test tone, so the shell and offline renders play it. It isn't final sound design, but it must meet the `instruction.md` bar: no raw oscillator tone, nothing harsh, smooth evolution.

**Blocked by:** 04, 05

**Status:** resolved

- [x] Layer implements the layer contract and replaces the test tone in the engine
- [x] Gentle harmonic content with gentle filtering and slow drift driven by the seeded random source
- [x] Test: a long render (≥ 30s) passes peak, click, NaN and silence assertions
- [x] Test: spectral balance shows no harsh high-frequency energy and no excessive sub-bass
- [x] Test: output is not static over time (measurable slow variation) while staying click-free
- [ ] WAV render saved, and a critical listening pass done and noted in the development-status document
- [x] App shell plays this layer live via start/stop
- [x] Changelog updated

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Ticked the items backed by repo evidence:

- `src/engine/layers/harmonic-pad.ts` implements the layer contract and replaces the tracer test tone; no test-tone code remains.
- Gentle harmonic content and slow drift: just-intoned partials, a soft low-pass and seeded drift (now via the shared modulation bank), covered by `src/engine/harmonic-pad.test.ts`.
- `harmonic-pad.test.ts`: a 45 s render passes peak, click, NaN/denormal and silence assertions; spectral balance shows no harsh highs or excessive sub-bass; level and brightness drift measurably without clicks; three further seeds pass the same checks.
- The app shell plays it live from the single start/stop control (`src/app/App.tsx`, `src/app/liveEngine.test.ts`).
- `CHANGELOG.md` records the layer ("First real AURA layer, the harmonic pad (ticket 06)").

Left open:

- **Critical listening pass**: the WAV export path exists (`saveRender` in `harmonic-pad.test.ts`; `npm run test:renders`), but no listening pass has been done or noted. `docs/development-status.md` records it as PENDING.
