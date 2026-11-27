# 06: Texture weights and bans

**What to build:** When I mark a texture as distracting, it becomes steadily less likely to appear in that mode, without the mode losing its character. I can also ban a texture outright so it never plays.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Each mode's sound design declares which textures are eligible for personalisation
- [ ] Preference bias carries texture weight multipliers bounded to a documented floor and ceiling; zero only for an explicit ban
- [ ] Facade records "texture distracting" feedback and ban/unban
- [ ] Shell exposes "this texture is distracting" and ban for the currently active textures
- [ ] Facade tests: repeated dislikes reduce the weight but never below the floor; a ban gives zero; unban restores learned weighting
- [ ] Engine tests (long offline render, fixed seed): a reduced weight lowers how often the texture occurs; a banned texture never appears; renders pass all safety assertions
