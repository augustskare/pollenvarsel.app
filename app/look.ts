// How a day looks: the title, the watercolor wash behind it and the small
// rings for each pollen type. Plain data, no markup, so it can be tested.

import type { NaafPollenKey, Pollen } from "./naaf.ts";

/** One color per pollen type, loosely after the plant. */
export const POLLEN_COLOR: Record<NaafPollenKey, string> = {
  hassel: "#b5835a",
  or: "#e4713f",
  salix: "#b9c82e",
  bjork: "#f5b700",
  gress: "#3fb36e",
  burot: "#9a7be0",
};

/** Colors for a day with nothing in the air: a pale sky and new leaves. */
const CALM = ["#9cc9d6", "#bfe0b4"];

/** Highest level among the given pollen, 0–4. */
export function levelOf(pollen: Pollen[]): number {
  return Math.max(0, ...pollen.map((p) => p.distribution));
}

const TITLES = [
  ["Fri luft.", "Pust helt ned i magen.", "Ingenting å nyse av."],
  ["Bare et lite pust av noe.", "Det kiler så vidt.", "Lufta har litt å si."],
  ["Ha lommetørkleet klart.", "Naturen har våknet.", "Nesa merker det."],
  ["Trærne er i full gang.", "Lukk vinduet, kanskje.", "Atsjo-vær."],
  ["Lufta er tykk av det.", "En dag for innesyssel.", "Trærne har gått amok."],
];

/** A short title for the day's level. The same all day, another tomorrow. */
export function titleFor(level: number, date: string): string {
  const options = TITLES[Math.min(4, Math.max(0, level))];
  const day = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return options[(Number.isFinite(day) ? day : 0) % options.length];
}

export interface Blob {
  color: string;
  /** Center and size, in % of the frame. */
  x: number;
  y: number;
  size: number;
  opacity: number;
  /** Rotation in degrees, for the uneven watercolor shape. */
  turn: number;
}

/**
 * The watercolor wash: one blob per level step of each pollen in the air,
 * bigger and stronger the more there is. A bad day fills the frame with
 * color; a calm day leaves the paper almost bare.
 */
export function washFor(pollen: Pollen[]): Blob[] {
  const active = pollen.filter((p) => p.distribution > 0).sort((a, b) => b.distribution - a.distribution);
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  if (!active.length) {
    return CALM.map((color, i) => ({
      color,
      x: i ? 80 : 15,
      y: i ? 85 : 10,
      size: 55,
      opacity: 0.22,
      turn: i * 40,
    }));
  }

  return active.flatMap((p, i) =>
    Array.from({ length: p.distribution }, (_, k) => ({
      color: POLLEN_COLOR[p.id],
      // The strongest pollen starts near the top, the rest spread downwards.
      x: 10 + rand() * 80,
      y: Math.min(95, 5 + ((i + k * 0.6) / Math.max(1, active.length)) * 70 + rand() * 25),
      size: 38 + p.distribution * 10 + rand() * 12,
      opacity: 0.14 + p.distribution * 0.08,
      turn: Math.round(rand() * 360),
    }))
  );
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
