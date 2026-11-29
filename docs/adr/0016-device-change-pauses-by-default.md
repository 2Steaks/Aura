---
Status: accepted
---

# A change of output device pauses playback by default

When the set of audio devices changes while AURA plays, the Audio Lifecycle controller fades the sound out over the short stop fade and shows "Your headphones or speakers changed, so AURA paused. Tap play to carry on." A setting ("When headphones or speakers change: Pause / Keep playing") lets the listener choose to carry on instead.

## Context

The web gives one signal, `devicechange`, for any change: headphones unplugged, AirPods connecting or disconnecting, a monitor's speakers appearing. It doesn't say which way the change went, and without microphone permission it can't reliably say which device is now the output. The worst case is the common one: headphones come out on a train and a soundscape starts playing from the phone speaker.

## Decision

- **Pause by default**, with the short fade (2.5 s), never a cut. Pausing on a harmless change (headphones going in) costs one tap; carrying on through a harmful one (headphones coming out) can't be undone.
- **One-tap resume**: the play button says what happened and carries on with the start fade.
- **The choice is the listener's**, stored with their preferences.
- **No device picker** (`setSinkId`): out of scope for this phase, and unavailable on iOS.

## Consequences

- Connecting headphones mid-session pauses too. That is the accepted cost.
- Whether iOS Safari fires `devicechange` for AirPods and the headphone socket is to be verified on a device (local-first ticket 12); where it doesn't, the system's own routing applies and AURA behaves as before.

## Alternatives considered

- **Carry on by default**: the more convenient default when the change is benign, and the embarrassing one when it isn't.
- **Guess the direction from `enumerateDevices()`**: needs microphone permission for device labels, which AURA has no other reason to ask for.
