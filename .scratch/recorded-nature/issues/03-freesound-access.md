# 03: Freesound access for curation

**Status:** ready-for-human

**Blocked by:** none

Curation searches Freesound (API key) and downloads originals (OAuth sign-in, 24 h token).

- [ ] Owner: put `FREESOUND_API_KEY` and `FREESOUND_CLIENT_ID` in `../soundscape-skills/.env` (gitignored).
- [ ] Owner, when fetching: `python -m soundscape freesound login` there, and add the printed token to the same `.env`.
