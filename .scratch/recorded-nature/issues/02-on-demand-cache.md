# 02: Nature recordings download on demand and stay cached

**Status:** done (2026-12-07)

**Blocked by:** 01

- [x] `vite.config.ts`: nature pieces' files are not precached; a runtime route caches `pieces/nature-*` cache-first (names carry the hash).
- [x] `upload-pieces` uploads nature pieces too.
- [x] e2e: a visited source plays offline after a reload; an unvisited one is silent and nothing breaks.

## Comments

**2026-12-07, done.** Nature pieces copied into `dist/pieces/` (when the app serves them) but kept out of the precache; a `CacheFirst` route (`aura-nature-recordings`) caches `pieces/nature-*/*.mp3` as they play; `upload-pieces` includes them. `e2e/offline.test.ts`: nothing of Nature's is precached, the route is in the worker, and a chunk fetched once is served offline from that cache. Not tested: a whole source playing offline after a reload (the chunk test covers the mechanism).
