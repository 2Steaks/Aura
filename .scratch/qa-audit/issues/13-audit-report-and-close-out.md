# 13: Audit report and close-out

**What to build:** The honest record that hands a known-good AURA to handoff 8. A feature verification matrix covering every user-facing feature (verification method, result, evidence link to test or checklist). An audit report summarising findings by area and severity. A known-limitations document gathering every deferred defect, browser restriction (background playback, iOS audio behaviour, install limits) and untested area. A content sweep of app and docs for scientific, cognitive or health claims. Changelog and development status updated. Audit-suite command added to CLAUDE.md. The single verification command and the audit suite both pass cleanly.

Spec: `.scratch/qa-audit/spec.md` (stories 1, 55–56, 76–81).

**Blocked by:** 03, 04, 05, 06, 07, 08, 09, 10, 11, 12

**Status:** ready-for-agent

- [ ] Feature verification matrix complete; no feature marked done without evidence
- [ ] Audit report written, covering functional, audio, lifecycle, browser, accessibility and performance
- [ ] Known-limitations document lists every deferral and browser restriction
- [ ] Content sweep finds no scientific or health claims (or they're removed)
- [ ] Every defect issue under this spec is resolved or explicitly deferred to known limitations
- [ ] Changelog and development status updated
- [ ] CLAUDE.md documents the audit-suite command
- [ ] Verify command and audit suite both pass, with output recorded in the report
