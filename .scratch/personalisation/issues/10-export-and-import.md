# 10: Export and import

**What to build:** I can export all my personal data as one readable JSON file to inspect, back up or move to another device myself, and import such a file to restore or transfer my profile. A bad file can never damage my existing data, and AURA is honest that nothing syncs automatically.

**Blocked by:** 07, 09

**Status:** ready-for-agent

- [ ] Export: one JSON document with schema version, export timestamp, app version, settings, events, sessions and favourites; the derived profile is included for readability only
- [ ] Import validates structure and schema version; malformed, truncated or newer-than-supported files are rejected with a clear message and existing data unchanged
- [ ] Import replaces all data atomically, only after the user confirms; the profile is recomputed from imported events (the included profile is ignored); merging is not supported
- [ ] Shell exposes export (file download) and import (file picker plus confirmation), with copy stating that data stays on this device and doesn't sync between devices
- [ ] Facade tests: export→reset→import gives an identical profile, bias, history and favourites; each kind of invalid file is rejected and leaves data untouched; a failure partway through import leaves the prior data intact
- [ ] Manually verified: export file downloads and imports successfully in desktop Chrome
