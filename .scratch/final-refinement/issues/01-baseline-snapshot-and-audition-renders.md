# 01: Baseline snapshot and audition renders

**What to build:** A fixed "before" reference for the whole refinement pass. Put the repo under version control and commit the pre-refinement state. Render audition WAVs for every mode at three seeds and at more than one session length, then record the baseline measurements, so every later sound change can be A/B compared by ear and by number.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The repo is a git repository with the pre-refinement state committed and tagged as the baseline
- [ ] One documented command renders audition WAVs for all four modes at three fixed seeds, including at least one long render
- [ ] Baseline measurements (peak, RMS, coarse spectral balance) for each mode and seed are recorded in the development-status document
- [ ] A short written listening log per mode notes what currently sounds repetitive, artificial, harsh, boomy or distracting; it becomes the worklist for tickets 03–07
- [ ] CLAUDE.md lists the audition-render command
