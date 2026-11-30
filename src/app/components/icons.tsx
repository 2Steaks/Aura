/** Inline SVG icons (no icon dependency): drawn on a 24-unit grid, stroked in currentColor. */
import type { SVGProps } from 'react';
import { SOUNDSCAPE_ICONS } from './soundscape-icons.ts';

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
};

export function PlayIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path
        d="M8.5 5.8v12.4a.6.6 0 0 0 .9.5l9.6-6.2a.6.6 0 0 0 0-1L9.4 5.3a.6.6 0 0 0-.9.5Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="7" y="5.5" width="3.2" height="13" rx="1.1" fill="currentColor" stroke="none" />
      <rect x="13.8" y="5.5" width="3.2" height="13" rx="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" />
    </svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 8h14M5 12h14M5 16h9" />
    </svg>
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6Z" />
    </svg>
  );
}

/** The Nature blender's sources (ADR 0021), keyed by their engine id. */
export function NatureIcon({ source, ...props }: IconProps & { readonly source: string }) {
  return (
    <svg {...base} {...props}>
      {(SOUNDSCAPE_ICONS[source] ?? []).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** A Soundscape's icon (`SOUNDSCAPE_ICONS`); an unknown one draws the leaves. */
export function SoundscapeIcon({ icon, ...props }: IconProps & { readonly icon: string }) {
  return <NatureIcon source={icon in SOUNDSCAPE_ICONS ? icon : 'leaves'} {...props} />;
}
