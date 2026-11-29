---
Status: accepted
---

# The Local Store is the personalisation store, extended, without `idb`

Handoff 6 specifies a new Local Store module on IndexedDB through the `idb` wrapper, holding preferences, presets, sessions, feedback and the profile. By the time handoff 6 started, personalisation (handoff 4) had already built exactly that store on raw IndexedDB: events (the feedback the profile is folded from), sessions, favourites (the listener's presets) and the learning settings, with atomic multi-store writes, deletion by session and by Mode, an atomic replace for import, and a contract-tested in-memory twin. The Local Store is that store, extended, rather than a second module beside it.

## Decision

- **One store, one database** (`aura-personalisation`), with the handoff-6 additions: the interface's preferences (they moved from localStorage, which now holds only small conveniences), a meta store with the migration log, a status report (implementation, schema version, migrations, persistence, usage), a persistence request, typed `StorageError`s (`quota`, `closed`, `failed`), closing on `versionchange` so another tab's upgrade is never blocked, and `openLocalStore`, which falls back to the in-memory implementation where IndexedDB can't be opened.
- **Migrations are ordered steps**, one per schema version, all applied inside the single upgrade transaction, each logged in the meta store.
- **No `idb` dependency.** The wrapper's benefit is avoiding transaction-lifetime mistakes; the store already handles them in a few small helpers (`run`, `atomically`), and the contract suite runs every operation against real IndexedDB. A dependency that would rewrite working, tested code buys nothing the listener can hear or see.
- **"Presets" are favourites, "feedback" is the event log, and "the profile" is derived**, never stored: it is a deterministic fold over the events at a given time (ADR 0012). Storing it would make two sources of truth.

## Consequences

- Personalisation, the interface and (later) the audio lifecycle reach storage through this one port, as the spec wants; nothing else touches IndexedDB.
- The export file keeps the format personalisation defined (`aura-personal-data`, schema 1), with the interface's settings riding along as `interfaceSettings`.
- If transaction handling ever grows beyond a few helpers, adopting `idb` remains a contained change inside `store.ts`.

## Alternatives considered

- **A new Local Store on `idb` beside the personalisation store**: two databases or two access layers for one listener's data, and a migration of working code for no listener-facing gain.
- **Rewriting the personalisation store on `idb`**: replaces a working, tested feature, which the project rules ask us not to do without cause.
