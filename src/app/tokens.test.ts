/**
 * The design tokens' text colours against the surfaces they sit on: WCAG AA (4.5:1 for body
 * text) on the darkest and lightest backgrounds the interface uses. Reads the real tokens
 * from the stylesheet the App loads.
 */
import { describe, expect, it } from 'vitest';
import './styles/global.css';
import { PRESETS } from '../engine/index.ts';
import { SOUNDSCAPE_ICON_NAMES } from './components/soundscape-icons.ts';
import { CLAIM_WORDS, DEVICE_CHANGED_COPY, MODE_COPY, PROBLEM_COPY } from './copy.ts';
import { NATURE_ICONS } from './listening/nature.ts';

const AA_BODY = 4.5;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Resolve any CSS colour to [r, g, b] (0–255) through the browser. */
function rgb(colour: string): [number, number, number] {
  const probe = document.createElement('div');
  probe.style.color = colour;
  document.body.append(probe);
  const parts =
    getComputedStyle(probe)
      .color.match(/[\d.]+/g)
      ?.map(Number) ?? [];
  probe.remove();
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function luminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const [a, b] = [luminance(rgb(foreground)), luminance(rgb(background))].sort((x, y) => y - x);
  return ((a ?? 0) + 0.05) / ((b ?? 0) + 0.05);
}

/** The surfaces text sits on: the background, the sheet, and the lightest blue (glass over it). */
const SURFACES = ['--color-night', '--color-navy', '--surface-sheet', '--color-deep-blue'];
const TEXT = [
  '--text-primary',
  '--text-secondary',
  '--text-tertiary',
  '--accent-deep-focus',
  '--accent-relax',
  '--accent-sleep',
  '--accent-adhd',
  '--color-cyan',
  '--color-warning',
];

describe('design tokens', () => {
  it('the bundled font is the type token', () => {
    expect(token('--font-sans')).toContain('Manrope Variable');
  });

  for (const text of TEXT) {
    for (const surface of SURFACES) {
      it(`${text} on ${surface} meets AA`, () => {
        expect(contrast(token(text), token(surface))).toBeGreaterThanOrEqual(AA_BODY);
      });
    }
  }
});

describe('interface copy', () => {
  it('describes sound, never a claimed effect', () => {
    const copy = [
      ...Object.values(MODE_COPY).flatMap((each) => [each.name, each.tagline, each.description]),
      ...Object.values(PROBLEM_COPY).flatMap((each) => [each.message, each.action]),
      // Designed Soundscapes bring their own (ADR 0024).
      ...PRESETS.flatMap((each) => [each.name, each.description ?? '']),
      DEVICE_CHANGED_COPY.message,
      DEVICE_CHANGED_COPY.action,
    ];
    for (const text of copy) {
      for (const word of CLAIM_WORDS) expect(text.toLowerCase()).not.toContain(word);
    }
  });
});

describe('Soundscape icons', () => {
  it('names only icons the app draws', () => {
    for (const preset of PRESETS) {
      if (preset.icon) expect(SOUNDSCAPE_ICON_NAMES, preset.id).toContain(preset.icon);
    }
  });

  it('gives every Nature cell a glyph the app draws', () => {
    for (const glyph of Object.values(NATURE_ICONS)) {
      expect(SOUNDSCAPE_ICON_NAMES).toContain(glyph);
    }
  });
});
