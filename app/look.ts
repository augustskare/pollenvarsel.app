// How a day looks: the title, the watercolor wash behind it and the small
// rings for each pollen type. Color always means how bad the day is, never
// which pollen it is.
// Plain data, no markup, so it can be tested.

import { lightDark, type Hue } from "./colors.ts";
import type { Pollen } from "./naaf.ts";

/**
 * Two Radix hues per color step, 0–4: plain grey, green-blue, yellow (amber, since Radix yellow
 * turns olive in dark mode), orange
 * and red. The first is the step's own color; the second is a neighbour, so
 * the wash has some depth without leaving the family.
 */
export const LEVEL_HUES: readonly (readonly [Hue, Hue])[] = [
  ["sand", "olive"],
  ["teal", "grass"],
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

/** How the day feels, from every pollen type the visitor follows together. */
export interface Mood {
  /**
   * The total load, 0 and up. Each NAAF level is about three times the one
   * below, so the pollen are added as 3^(level − 1) and the sum is turned
   * back into a level: one 3 scores 3, three 1s score 2, two 4s about 4.6,
   * four 4s about 5.3.
   */
  score: number;
  /** Where on the color scale the day sits, 0–4, between steps for mixes. */
  color: number;
  /** The nearest color step, 0–4, for titles and text colors. */
  level: number;
}

export function moodOf(pollen: Pollen[]): Mood {
  const load = pollen.reduce((sum, p) => (p.distribution > 0 ? sum + 3 ** (p.distribution - 1) : sum), 0);
  const score = load > 0 ? 1 + Math.log(load) / Math.log(3) : 0;
  // Up to orange the score is the color. Past it, red takes more than one
  // bad pollen: a single 4 sits between orange and red, two 4s are nearly red.
  const color = Math.min(4, score <= 3 ? score : 3 + (score - 3) / 2);
  return { score, color, level: clampLevel(color) };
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
 * Where the paint lands, and which Radix step of the step's hue (main) or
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

/** A Radix step that follows light and dark mode, for the wash. */
function paint(hue: Hue, step: number): string {
  // Radix dark steps 6–8 are browns and olives that go muddy under a blur,
  // so dark mode paints with the bright solid step and lets opacity vary.
  return lightDark(hue, step, 9);
}

/** `share` of `a` mixed into `b`, as CSS. */
export function mix(a: string, b: string, share: number): string {
  if (share <= 0.02) return b;
  if (share >= 0.98) return a;
  return `color-mix(in oklab, ${a} ${Math.round(share * 100)}%, ${b})`;
}

/**
 * The watercolor wash for a day. The color comes from where the day sits on
 * the scale; between two steps the paint is mixed, hotter at the top and
 * cooler towards the bottom. The total score decides how much paint there
 * is: a calm day leaves the paper almost bare, four bad pollen soak it.
 */
export function washFor(mood: Mood): Blob[] {
  const lo = Math.floor(mood.color);
  const hi = Math.min(4, lo + 1);
  const f = mood.color - lo;
  const heavy = Math.min(mood.score, 6);
  const count = 3 + Math.ceil(Math.min(heavy, 4) * 0.75);
  return LAYOUT.slice(0, count).map(({ hue, step, ...spot }, i) => {
    // Lean the top towards the hotter color and the bottom towards the cooler.
    const local = Math.min(1, Math.max(0, f + (0.5 - spot.y / 100) * Math.sin(Math.PI * f)));
    return {
      ...spot,
      color: mix(paint(LEVEL_HUES[hi][hue], step), paint(LEVEL_HUES[lo][hue], step), local),
      size: spot.size * (0.85 + heavy * 0.05),
      opacity: Math.min(0.95, Math.max(0.35, (0.5 + heavy * 0.08) * (1 - i * 0.08))),
    };
  });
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
