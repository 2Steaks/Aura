# 02: Category home and Soundscape grid

**Status:** resolved (2026-11-30), except the explorer's preview, which stays in Menu → Soundscapes

**Blocked by:** 01

- [ ] Home shows four categories in this order: ADHD, Sleep, Focus, Relax (ADHD greyed as "coming soon" until ticket 04 lands). "Deep Focus" is labelled "Focus"; ids unchanged.
- [ ] Tapping a category opens a grid of its Soundscapes: icon + name, the playing one marked. Replaces the Mode selector and absorbs the explorer's audition (preview, Keep, back).
- [ ] Each Preset gets an `icon` id; icons are local SVGs in `src/app/components/icons.tsx`, drawn in the app's line style.
- [ ] iPhone-width layout and keyboard/screen-reader paths covered (`a11y.test.tsx`).
