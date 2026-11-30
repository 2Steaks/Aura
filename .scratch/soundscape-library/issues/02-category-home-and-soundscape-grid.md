# 02: Category home and Soundscape grid

**Status:** ready-for-agent

**Blocked by:** 01

- [ ] Home shows four categories in this order: ADHD, Sleep, Focus, Relax (ADHD greyed as "coming soon" until ticket 04 lands). "Deep Focus" is labelled "Focus"; ids unchanged.
- [ ] Tapping a category opens a grid of its Soundscapes: icon + name, the playing one marked. Replaces the Mode selector and absorbs the explorer's audition (preview, Keep, back).
- [ ] Each Preset gets an `icon` id; icons are local SVGs in `src/app/components/icons.tsx`, drawn in the app's line style.
- [ ] Creative is hidden from home; stored sessions and favourites that point at it still play.
- [ ] iPhone-width layout and keyboard/screen-reader paths covered (`a11y.test.tsx`).
