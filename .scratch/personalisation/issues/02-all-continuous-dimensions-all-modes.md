# 02: Every continuous dimension in all four modes, with per-mode caps

**What to build:** Directional feedback for intensity, movement, brightness and density works in Deep Focus, Creative, Relax and Sleep. Each mode decides how it can safely be personalised, so no amount of feedback can push a mode outside its character or remove its variation.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Each mode's sound-design definition declares, for every continuous preference dimension, its mapping onto parameters and variation ranges and its maximum allowed shift (for example, Sleep tightly caps rising movement and brightness)
- [ ] Preference bias carries a bounded offset and a bounded narrowing factor per continuous dimension
- [ ] Exploration floor: narrowing never reduces a dimension below a documented minimum share of its designed variation range
- [ ] Shell exposes directional feedback for all four dimensions
- [ ] Engine tests: in each mode, each dimension's bias moves its audio correlate in the expected direction (movement → modulation variance, brightness → spectral balance, intensity → RMS within safe bounds, density → event or onset rate where applicable)
- [ ] Engine tests: maximum and minimum bias on every dimension in every mode stay within designed ranges and pass peak, click, NaN and harshness assertions over a long render
- [ ] Facade test: bias never exceeds the mode's caps or breaches the exploration floor
- [ ] WAV renders of extreme biases per mode saved and critically listened to; caps tightened where anything sounds worse; notes in development status
