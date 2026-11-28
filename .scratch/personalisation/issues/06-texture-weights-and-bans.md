# 06: Texture weights and bans

**What to build:** When I mark a texture as distracting, it becomes steadily less likely to appear in that mode, without the mode losing its character. I can also ban a texture outright so it never plays.

**Blocked by:** 03

**Status:** implemented (manual browser check PENDING; per-Mode eligible lists: sound design)

- [x] Each mode's sound design declares which textures are eligible for personalisation
- [x] Preference bias carries texture weight multipliers bounded to a documented floor and ceiling; zero only for an explicit ban
- [x] Facade records "texture distracting" feedback and ban/unban
- [x] Shell exposes "this texture is distracting" and ban for the currently active textures
- [x] Facade tests: repeated dislikes reduce the weight but never below the floor; a ban gives zero; unban restores learned weighting
- [x] Engine tests (long offline render, fixed seed): a reduced weight lowers how often the texture occurs; a banned texture never appears; renders pass all safety assertions

## Comments

**2026-11-28, implemented.**

- **Engine.** The bias gains `textures` (multipliers within 0.25–1.5, or 0 for a ban). `personalise()` applies them to the Soundscape's noise colours and event weights. Learned weights touch only the Mode's eligible textures (`personalisation.textures`); a ban touches any.
- **Personalisation.** "Distracting" and ban/unban events; the texture lean is folded like a dimension's; ratings vote on the textures in their fingerprint.
- **Shell.** Distracting and Ban/Unban for each texture currently sounding.
- **Fixed in passing.** `setPreferenceBias` reloaded the narrowed ranges without the wind-down that sound design's sleep timer had since added to `audible()`. It now reloads `audible()` itself.
- **Each Mode's eligible list** is sound design's to set. All six are eligible by default.
- **Not done:** the manual check in the browser.
