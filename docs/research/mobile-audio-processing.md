# How soundscape apps make mobile audio affordable

Research, 2026-11-29. Prompted by AURA's sound breaking up on a phone when served from the VPS. The question: how do Endel and similar apps generate endless soundscapes that a phone can play without dropouts, and what should AURA take from them?

Confidence is marked per claim: **stated** (the company or developer says so), **reported** (press or third parties), **inferred** (my reading, not confirmed).

## Summary

None of the apps that run smoothly on phones synthesise their whole sound in real time the way AURA does. They split the work in two:

- **Expensive work happens ahead of time**, on a composer's computer or a server: recording, synthesis, effects and mastering, baked into audio files ("stems" or loops).
- **Cheap work happens live on the device**: choosing which stems to play, when, how loud, and with what slow filter or volume movement. Playing back a decoded file costs the phone close to nothing.

The one web app built the AURA way (Generative.fm: everything in the browser, live) has the same symptom AURA does: its developer says many pieces "snap, crackle and pop" on mobile.

## App by app

### Endel (the benchmark)

- **On device, offline.** Soundscapes are generated on the phone from sound banks stored on it, and the app needs no internet connection for normal use (**stated**, App Store listing). Unused soundscapes can be deleted in Settings, so each soundscape is a downloaded bank (**stated**).
- **Built from stems.** The engine (called "Pacific") sequences and layers a large library of stems made by Endel's composers and licensed artists, rather than looping a finished track (**reported**: TechCrunch, Wikipedia). Its patents cover "generating a continuous music soundscape using automatic composition" and "automatic generation and multiplication of audio stems" (**stated**, patent titles).
- **Personalisation drives choices, not DSP.** Time of day, weather, heart rate and motion pick and arrange material (**stated**). Only weather and location need a network (**reported**).
- **Native app**, not a web page (**stated**). It plays through the platform's audio stack, with none of the browser's overhead or scheduling limits.

So Endel's live work is mostly playing and crossfading pre-made audio, plus light filtering and mixing (**inferred** from the above). That costs a fraction of what AURA does, which generates every oscillator, noise source and reverb tail live.

### Mubert

- **Generated on a server and streamed.** Mubert has a server-side player that produces an endless real-time audio stream per link, alongside a JavaScript client player (**stated**, via Alex Bainter's analysis of Mubert's docs).
- **Built from loops** made in a DAW and uploaded, each exactly 1–64 bars long so they line up (**stated**).

This is the "server does the work" model you asked about. Mubert uses it, but Endel doesn't. It needs a connection and per-listener server cost, and it conflicts with AURA's local-first, offline brief.

### Brain.fm

- Music composed with algorithmic and AI help, then **delivered as a streaming service** (**reported**). Generation happens before delivery, not live on the phone (**inferred**). Already out of scope for AURA as a product model.

### myNoise

- **Recorded stems, mixed live in the browser.** Each generator is 10 stems, one per octave band, controlled by 10 sliders. A custom Web Audio engine keeps them in sync (**stated**, myNoise help pages). All material is real recordings, nothing AI-generated (**stated**).
- Live processing is gain per stem, which is cheap enough for any phone. Variation comes from optional slow slider animation, not synthesis.

This is the closest proof that a web app can sound rich on a phone: Web Audio is fine, as long as the live work is mixing rather than synthesis.

### Generative.fm (the cautionary example)

- Web app and PWA with offline caching, very like AURA (**stated**).
- Uses **samples** (orchestral sample libraries) played through Tone.js, with live scheduling and effects in the browser (**stated**).
- Its developer acknowledges that many pieces crackle on mobile (**stated**).

Even with samples rather than oscillators, a browser engine with live effects runs out of headroom on phones. Using samples isn't enough on its own; the live effects chain has to be light too.

### Bloom (Eno and Chilvers)

- Native iOS app; tones triggered and looped by the generative system over a drone, with a limited set of sound types (**reported**). Generative arrangement over a small palette of prepared sounds (**inferred**).

### Calm, Headspace, Noisli, Dark Noise

- Long pre-rendered recordings or loops, mixed by the user (**reported** for Noisli and Dark Noise). No generative engine. They're cheap, but they repeat.

## Why AURA breaks up on a phone

AURA's live graph (from `src/engine/`):

- Up to 32 sounding oscillators steady, 42 during a soundscape change (`docs/development-status.md`, ticket 10).
- One `ConvolverNode` with an impulse response of up to 5 s (`src/engine/space/space-stage.ts`), plus a cross-fed stereo delay. A long convolution is the classic expensive node: FFT convolution is affordable on desktop CPUs, but the Web Audio spec authors themselves warn it may not hold on mobile.
- An `AudioWorklet` for noise (`src/engine/noise/`). Worklets run in 128-sample blocks, and there are open reports of distortion on mobile browsers under load (WebAudio spec issue #2632).
- A WebGL visualisation competing for the same CPU and battery.
- Safari-specific: Safari has open bugs for crackle and choppy audio that Chrome on the same hardware doesn't show (WebKit bugs 227199, 218762, and others).

The offline benchmark (12× real time on a desktop) says nothing about a phone's live headroom, and live CPU on an iPhone has never been measured.

## What AURA could take from this

In order of cost and impact:

1. **Measure first.** On the phone: try Battery saver, then Visuals off. If you can connect the phone to a Mac, Safari's Web Inspector timeline shows the audio thread's load. This tells us which cost matters.
2. **Lighten the live graph on phones** (small change, keeps the AURA design):
   - default to the `reduced` tier on mobile, or step down automatically when the context reports underruns (Chrome's `AudioContext` exposes render-capacity data where available);
   - replace or shorten the 5 s convolution on phones. A short IR or a cheap feedback-delay reverb costs a fraction of it;
   - cap the visualisation lower on phones, or turn it off by default there.
3. **The Endel model: pre-rendered stems, arranged live** (a large change; the strongest fix for phones):
   - AURA's own engine renders each Mode's layers offline (the `npm run audition` pipeline already renders WAVs) into a bank of long, loopable stems: pads in each harmony, drones, noise beds, texture one-shots, *with the reverb baked in*;
   - on the phone, the Generative director keeps choosing chords, layers, levels and slow filter moves, but triggers and crossfades stems instead of building oscillators;
   - trade-offs: a download per Mode (likely tens of MB as Opus or AAC; the PWA cache can hold it), variation limited to what was rendered (enough stems and random combination keep it from audibly looping), and macros that move synthesis parameters (brightness, movement) become choices between stems plus filtering;
   - a hybrid is possible: stems for the heavy layers (pads with their reverb), live synthesis for the cheap ones (drone, noise), and full live synthesis kept for desktop.
4. **Not recommended: server-side generation and streaming** (the Mubert model). It breaks offline use, needs a running engine per listener on the VPS, and Endel shows it isn't necessary.

My recommendation: do step 1 now, and step 2 if it fixes the phone. If the phone still breaks up at the reduced tier with Visuals off, that's the evidence for step 3, and it deserves an ADR, because it changes the engine's core approach.

## Sources

- Endel on the App Store (offline, on-device sound banks): https://apps.apple.com/app/id1346247457
- Endel (app), Wikipedia: https://en.wikipedia.org/wiki/Endel_(app)
- TechCrunch, Endel and Sony: https://techcrunch.com/2022/05/20/endel-sony-partnership/
- Endel patents, Justia: https://patents.justia.com/assignee/endel-sound-gmbh
- Fairly Trained: Endel, ethics of genAI for music: https://sixpeas.substack.com/p/fairly-trained-companies-endel-part3
- Alex Bainter, How Mubert (Probably) Works: https://medium.com/@alexbainter/how-mubert-probably-works-e44de23c45bd
- Generative.fm generators (samples, Tone.js): https://github.com/generativefm/generators
- Generative.fm on Hacker News (mobile crackle): https://news.ycombinator.com/item?id=19397817
- myNoise player help (10 stems, Web Audio engine): https://mynoise.net/NoiseMachines/help.php
- myNoise FAQ: https://mynoise.net/faq.php
- Bloom (software), Wikipedia: https://en.wikipedia.org/wiki/Bloom_(software)
- Futurism on Brain.fm: https://futurism.com/theres-an-ai-thats-making-music-to-improve-your-brain-function
- Web Audio spec, convolution reverb notes: https://www.w3.org/TR/2015/WD-webaudio-20151208/convolution.html
- WebAudio spec issue #2632 (AudioWorklet on mobile): https://github.com/WebAudio/web-audio-api/issues/2632
- WebKit bug 227199: https://bugs.webkit.org/show_bug.cgi?id=227199
- WebKit bug 218762: https://bugs.webkit.org/show_bug.cgi?id=218762
- Audio Session API (MDN): https://developer.mozilla.org/en-US/docs/Web/API/Audio_Session_API

## Outcome (2026-11-29)

A profile of the live graph found the convolution reverb is ~38% of the engine's cost, while the oscillators are cheap, so stems would only have paid off with the reverb baked into every Layer. The owner chose the cheaper fix first: the reduced tier (Battery saver) now uses an algorithmic reverb in an AudioWorklet and one panner per pad voice, and is on by default on phones. It's ~28% cheaper than the full tier. See [ADR 0020](../adr/0020-algorithmic-room-for-the-reduced-tier.md). Stems remain the next step if the phone still breaks up.
