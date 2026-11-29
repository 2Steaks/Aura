/** Inline SVG icons (no icon dependency): drawn on a 24-unit grid, stroked in currentColor. */
import type { SVGProps } from 'react';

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

/** The Nature blender's sources (ADR 0019), keyed by their engine id. */
const NATURE_PATHS: Readonly<Record<string, readonly string[]>> = {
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
  rain: [
    'M7.5 13.5a3.75 3.75 0 0 1 .3-7.5 5 5 0 0 1 9.4 1.4 3 3 0 0 1-.4 6.1Z',
    'M8.5 16.5 7.5 19',
    'M12.5 16.5l-1 2.5',
    'M16.5 16.5l-1 2.5',
  ],
  branches: ['M4 20 19 5', 'M9.5 14.5 5 13', 'M12.5 11.5l.5-5', 'M15.5 8.5l4 .5', 'M7 17l-1.5 3'],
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
};

export function NatureIcon({ source, ...props }: IconProps & { readonly source: string }) {
  return (
    <svg {...base} {...props}>
      {(NATURE_PATHS[source] ?? []).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
