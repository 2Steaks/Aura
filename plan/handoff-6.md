AURA — Local-First Architecture

Implement complete local-first operation.

Storage

Use IndexedDB for:

User preferences
Soundscape presets
Session history
Feedback
Personalisation data

Use local storage only for small non-sensitive application preferences where appropriate.

Offline

Implement a Progressive Web App.

Requirements:

Installable on compatible devices.
Application shell cached locally.
Offline operation after initial installation.
Audio generated locally.
No mandatory server.
No external audio API.
Local assets and fonts.
Privacy

All personal information must remain on the device.

Provide:

Clear data controls
Export functionality
Reset functionality
Storage explanation
Cross-device limitations

Do not imply that local data automatically synchronises between devices.

Offer a user-controlled export/import mechanism for transferring profiles.

Audio lifecycle

Handle:

Browser autoplay restrictions
AudioContext suspension
Resume after interruption
Device changes
Mobile background behaviour
Battery and performance considerations

Test Safari on iOS and Chromium-based browsers.

Do not promise uninterrupted background playback where browser restrictions prevent it.