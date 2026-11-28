# 14: Same-Seed renders differ slightly under a loaded test run

**Status:** needs-triage

**Found in:** ticket 06, narrowed in ticket 09 (development status, Open investigation).

In the full suite only, the first render of `control.test.ts`'s stop-and-restart scenario differs from an identical second render. The difference starts exactly at the restart and grows with the new Bloom's fade-in, to at most 9.8e-4 (−60 dBFS). It's exact when the file runs on its own. No node input or AudioParam has three or more connections. The test bound is 2e-3 for now.

- [ ] Instrument the new Bloom's scheduled values (detunes, start times, envelope points) in both renders and compare.
- [ ] Find the load-dependent input, fix it, and restore an exact-identity assertion.
