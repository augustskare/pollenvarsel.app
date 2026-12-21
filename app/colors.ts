// The app's colors, all from Radix Colors (https://www.radix-ui.com/colors):
// twelve steps per hue, made to work together, each with a matching dark
// scale. Every scale becomes CSS custom properties, --sand-1 … --sand-12,
// that switch between light and dark with light-dark().
//
// Steps, roughly: 1–2 backgrounds, 3–5 component backgrounds, 6–8 borders,
// 9–10 solid color, 11 muted text, 12 text.

import {
  amber,
  amberDark,
  grass,
  grassDark,
  orange,
  orangeDark,
  crimson,
  crimsonDark,
  olive,
  oliveDark,
  yellow,
  yellowDark,
  red,
  redDark,
  sand,
  sandA,
  sandDark,
  sandDarkA,
  sky,
  skyDark,
  teal,
  tealDark,
  tomato,
  tomatoDark,
} from "@radix-ui/colors";

type Scale = Record<string, string>;

const SCALES: Record<string, [light: Scale, dark: Scale]> = {
  sand: [sand, sandDark],
  "sand-a": [sandA, sandDarkA],
  sky: [sky, skyDark],
  teal: [teal, tealDark],
  grass: [grass, grassDark],
  amber: [amber, amberDark],
  orange: [orange, orangeDark],
  tomato: [tomato, tomatoDark],
  red: [red, redDark],
  crimson: [crimson, crimsonDark],
  olive: [olive, oliveDark],
  yellow: [yellow, yellowDark],
};

export type Hue = "sand" | "olive" | "sky" | "teal" | "grass" | "amber" | "yellow" | "orange" | "tomato" | "red" | "crimson";

/** Every scale as custom properties, for the page's :root. */
export function colorProperties(): string {
  return Object.entries(SCALES)
    .flatMap(([name, [light, dark]]) => {
      const l = Object.values(light);
      const d = Object.values(dark);
      return l.map((value, i) => `--${name}-${i + 1}: light-dark(${value}, ${d[i]});`);
    })
    .join("\n    ");
}

/** One step in light mode and another in dark, where the two need to differ. */
export function lightDark(hue: Hue | "sand-a", lightStep: number, darkStep: number): string {
  const [light, dark] = SCALES[hue];
  return `light-dark(${Object.values(light)[lightStep - 1]}, ${Object.values(dark)[darkStep - 1]})`;
}

/** The plain hex value of one step, for places CSS can't reach, like <meta name="theme-color">. */
export function hex(hue: Hue, step: number, mode: "light" | "dark"): string {
  const [light, dark] = SCALES[hue];
  return Object.values(mode === "light" ? light : dark)[step - 1];
}
