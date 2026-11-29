---
Status: accepted
---

# An import replaces all personal data; it never merges

Importing an export file (the only way data moves between devices) replaces everything the Local Store holds: signals, sessions, favourites and the learning settings, in one transaction, after the listener has seen what the file contains and confirmed. The interface settings in the file replace the current ones too.

## Context

A listener with AURA on a phone and a laptop may expect an import to "combine" the two. The personal sound profile is a fold over the signals with time decay and contradiction handling (ADR 0012). Two devices' logs are two histories of different listening, in different rooms, on different speakers; interleaving them would produce a profile neither device learned, with doubled evidence where both devices agreed and cancelled evidence where they didn't. Merging favourites and sessions is easier, but a partial merge (some record types merged, others replaced) is harder to explain than either rule.

## Decision

- **Replace, never merge.** The preview says so in plain words ("It replaces everything here; nothing is merged") before the listener confirms.
- **Atomic.** One transaction over every personal store: a file that fails midway changes nothing.
- **Checked completely first.** Parsing, format, version (newer files are refused, older ones migrated in memory), and every record, before anything is touched.

## Consequences

- Moving to a new device is exact: the profile there is the one from the old device.
- Someone who wants to keep this device's data exports it first; the Privacy & data screen says to.
- A future merge would need its own design and evidence that it sounds better, not a default.

## Alternatives considered

- **Merging every record type**: a profile no device learned, and duplicated evidence.
- **Merging favourites only**: easy to implement, but a mixed rule is harder to trust than "replaces everything".
