/**
 * The icons a Soundscape may name (ADR 0024), as path data on the app's 24-unit grid, stroked in
 * currentColor. Plain data, no JSX, so the soundscape tool (`tools/soundscapes/`) can check a
 * name exists. The Nature blender maps each source to one of these glyphs (`NATURE_ICONS`).
 */
export const SOUNDSCAPE_ICONS: Readonly<Record<string, readonly string[]>> = {
  birds: [
    'M3 10c1.6-1.8 3.4-1.8 4.5 0 1.1-1.8 2.9-1.8 4.5 0',
    'M12 16c1.2-1.3 2.5-1.3 3.4 0 .9-1.3 2.2-1.3 3.4 0',
  ],
  brook: [
    'M3 7c3 0 3.5 3 7 3s4 3 11 3',
    'M3 12c3 0 3.5 3 7 3s4 3 11 3',
    'M17 7.5h.01',
    'M6 18.5h.01',
  ],
  lake: ['M3 8.5h18', 'M6.5 12.5h2', 'M10 16h2.8', 'M14 19.5h3.6'],
  rain: [
    'M7.5 13.5a3.75 3.75 0 0 1 .3-7.5 5 5 0 0 1 9.4 1.4 3 3 0 0 1-.4 6.1Z',
    'M8.5 16.5 7.5 19',
    'M12.5 16.5l-1 2.5',
    'M16.5 16.5l-1 2.5',
  ],
  leaves: ['M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z', 'M5 19l9-9', 'M3 7h4', 'M4 10h2'],
  wind: ['M3 9h10.5a2.5 2.5 0 1 0-2.5-2.5', 'M3 13h14.5a2.5 2.5 0 1 1-2.5 2.5', 'M3 17h6'],
  thunder: [
    'M7.5 12.5a3.75 3.75 0 0 1 .3-7.5 5 5 0 0 1 9.4 1.4 3 3 0 0 1-.4 6.1',
    'M12.5 11l-2.5 4.5h3.5L11 20',
  ],
  bonfire: [
    'M12 3.5c.8 2.7 3.8 4.2 3.8 7.8a3.8 3.8 0 0 1-7.6 0c0-1.7.8-2.8 1.8-3.8 0 1.7.9 2.7 2 2.7 0-2.6-.9-4.3 0-6.7Z',
    'M5 20.5l14-3',
    'M5 17.5l14 3',
  ],
  crickets: ['M15.5 4a7 7 0 1 0 5 11.3A6 6 0 0 1 15.5 4Z', 'M5 5.5h.01', 'M8.5 3.5h.01'],
  waves: [
    'M3 15.5c2 0 2.5-1.8 4.5-1.8s2.5 1.8 4.5 1.8 2.5-1.8 4.5-1.8 2.5 1.8 4.5 1.8',
    'M3 19.5c2 0 2.5-1.8 4.5-1.8s2.5 1.8 4.5 1.8 2.5-1.8 4.5-1.8 2.5 1.8 4.5 1.8',
    'M6 11.5c0-3.2 3-5.4 6.2-4.4',
  ],
  moon: ['M15.5 4a7 7 0 1 0 5 11.3A6 6 0 0 1 15.5 4Z'],
  sun: [
    'M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7Z',
    'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  ],
  dawn: ['M5 17a7 7 0 0 1 14 0', 'M3 20h18', 'M12 6v2M5.3 9.3l1.4 1.4M18.7 9.3l-1.4 1.4'],
  forest: [
    'M8 3.5 3.5 12h3L3 18h10l-3.5-6h3Z',
    'M8 18v2.5',
    'M16.5 7 13 13h2l-2.5 5h8L18 13h2Z',
    'M16.5 18v2.5',
  ],
  mountain: ['M2.5 19.5 9 8l4 7 2.5-4 6 8.5Z', 'M7.4 10.8 9 12.5l1.5-1.6'],
  noise: ['M3 12h2l1.5-5 2 10 2-12 2 14 2-11 2 8 1.5-4H21'],
  pulse: ['M3 12h4l2-5 3 10 2-5h7'],
};

export const SOUNDSCAPE_ICON_NAMES: readonly string[] = Object.keys(SOUNDSCAPE_ICONS);
