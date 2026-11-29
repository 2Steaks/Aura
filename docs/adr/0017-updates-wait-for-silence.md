---
Status: accepted
---

# A new version waits for silence and the listener's yes

AURA's service worker never takes over by itself. A new version downloads and installs in the background, then waits. The app offers it ("A new version of AURA is ready. Update now / Later") only while nothing is playing; accepting tells the waiting worker to take over and reloads the page into the new version. A version still waiting when every AURA window closes is simply there at the next launch.

## Context

`instruction.md` puts the listening experience first, and handoff 6 forbids an update reloading or swapping code mid-soundscape. The usual web patterns are `skipWaiting` with an automatic reload (cuts the sound) or `skipWaiting` without a reload (old page, new worker: mismatched assets on the next lazy load). Neither is acceptable for an app that is often left playing for hours.

## Decision

- **No `skipWaiting`, no `clientsClaim`** in the generated worker; it skips waiting only on a `SKIP_WAITING` message from the page.
- **The page offers the update only when the lifecycle's playback state isn't playing or starting.** "Later" keeps it waiting for this visit.
- **Accepting reloads once**, on `controllerchange`, so page and worker always match.
- **The app looks for updates hourly while open**, and at each launch (the browser's own check).
- **Old precaches are cleaned up** when a new worker activates.

## Consequences

- Someone who never pauses gets the update on their next launch, never mid-session.
- The reload on accepting is the only reload AURA ever does, and it happens in silence.
- Tested end to end: `e2e/update.test.ts` publishes a second build mid-test and checks that it waits while playing and applies only when accepted while paused.

## Alternatives considered

- **Automatic update on the next navigation**: AURA is one page; there is no next navigation.
- **Updating while playing with a cross-fade**: would need the old and new engines in one page across a reload, which the platform doesn't offer.
