// How a day looks: the title, the watercolor wash behind it and the small
// rings for each pollen type. Color always means level, never pollen type.
// Plain data, no markup, so it can be tested.

import { lightDark, type Hue } from "./colors.ts";
import type { Pollen } from "./naaf.ts";

/**
 * Two Radix hues per level, 0–4: a calm sky, new grass, sun, warm orange and
 * hot red. The first is the level's own color; the second is its neighbour
 * on the color wheel, so the wash has some depth without leaving the family.
 */
export const LEVEL_HUES: readonly (readonly [Hue, Hue])[] = [
  ["sky", "teal"],
  ["grass", "teal"],
  ["amber", "orange"],
  ["orange", "tomato"],
  ["red", "crimson"],
];

function clampLevel(level: number): number {
  return Math.min(4, Math.max(0, Math.round(level)));
}

/** Highest level among the given pollen, 0–4. */
export function levelOf(pollen: Pollen[]): number {
  return Math.max(0, ...pollen.map((p) => p.distribution));
}

const TITLES = [
  ["Fri luft", "Pust helt ned i magen", "Ingenting å nyse av"],
  ["Bare et lite pust av noe", "Det kiler så vidt", "Lufta har litt å si"],
  ["Ha lommetørkleet klart", "Naturen har våknet", "Nesa merker det"],
  ["Trærne er i full gang", "Lukk vinduet, kanskje", "Atsjo-vær"],
  ["Lufta er tykk av det", "En dag for innesyssel", "Trærne har gått amok"],
];

/** A short title for the day's level. The same all day, another tomorrow. */
export function titleFor(level: number, date: string): string {
  const options = TITLES[Math.min(4, Math.max(0, level))];
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return options[(Number.isFinite(day) ? day : 0) % options.length];
}

export interface Blob {
  color: string;
  /** Center and size, in % of the frame's width (x, size) and height (y). */
  x: number;
  y: number;
  size: number;
  opacity: number;
  /** Rotation in degrees, for the uneven watercolor shape. */
  turn: number;
}

/**
 * Where the paint lands, and which Radix step of the level's hue (main) or
 * its neighbour (mate). Heaviest behind the title, thinning downwards.
 */
const LAYOUT = [
  { x: 18, y: 8, size: 110, turn: 20, hue: 0, step: 8 },
  { x: 92, y: 22, size: 90, turn: 110, hue: 1, step: 7 },
  { x: 26, y: 42, size: 95, turn: 200, hue: 0, step: 6 },
  { x: 84, y: 58, size: 85, turn: 290, hue: 1, step: 8 },
  { x: 14, y: 76, size: 80, turn: 60, hue: 0, step: 7 },
  { x: 76, y: 96, size: 95, turn: 160, hue: 1, step: 6 },
];

/**
 * The watercolor wash for a day's level, 0–4. The color says how bad the day
 * is; a worse day also spreads more paint, and stronger, down the frame. A
 * calm day leaves the paper almost bare.
 */
export function washFor(level: number): Blob[] {
  const l = clampLevel(level);
  const hues = LEVEL_HUES[l];
  const count = 3 + Math.ceil(l * 0.75);
  return LAYOUT.slice(0, count).map(({ hue, step, ...spot }, i) => ({
    ...spot,
    // Radix dark steps 6–8 are browns and olives that go muddy under a blur,
    // so dark mode paints with the bright solid step and lets opacity vary.
    color: lightDark(hues[hue], step, 9),
    size: spot.size * (0.85 + l * 0.06),
    opacity: Math.max(0.35, (0.55 + l * 0.1) * (1 - i * 0.08)),
  }));
}

/** SVG path data for the four ring segments, with gaps between them. */
export function ringSegments(radius = 18, gap = 16): string[] {
  return [0, 1, 2, 3].map((i) => {
    const start = -90 + i * 90 + gap / 2;
    const end = start + 90 - gap;
    const point = (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return `${(radius * Math.cos(rad)).toFixed(2)} ${(radius * Math.sin(rad)).toFixed(2)}`;
    };
    return `M ${point(start)} A ${radius} ${radius} 0 0 1 ${point(end)}`;
  });
}
