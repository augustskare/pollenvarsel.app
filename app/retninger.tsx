// Six directions for the home screen, at /retninger. Not for merging.
//
// Each direction starts from a question you have when you look at your phone
// in the morning, not from a decoration. Colour still carries the day: every
// pollen has a hue, its level sets how strong, and the hues mix.
//
// ?data=ingen|lav|moderat|kraftig|ekstrem swaps the mock forecast for a preset
// with a realistic date for that kind of day, so season and sun times fit.
// ?ren hides the switcher (for screenshots).

import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { describe, LEVELS, POLLEN_TYPES, type Day, type NaafPollenKey, type Pollen } from "./naaf.ts";
import { Icon } from "./icons.tsx";

// ===========================================================================
// Model

export interface P {
  id: NaafPollenKey;
  name: string;
  level: number;
  label: string;
}

export interface DayModel {
  date: string;
  pollen: P[];
  max: number;
}

export interface Model {
  regionId: string;
  region: string;
  /** Hours since midnight, Oslo time. */
  time: number;
  days: DayModel[];
  today: DayModel;
  /** Today's pollen above 0, strongest first. */
  active: P[];
  max: number;
  severity: string;
  description: string;
  seed: number;
}

type Values = Partial<Record<NaafPollenKey, number>>;

/** Typical days, with dates in their season and three days ahead. */
export const PRESETS: Record<string, { date: string | null; days: Values[] }> = {
  ingen: { date: null, days: [{}, {}, {}] },
  lav: { date: "2027-03-16", days: [{ hassel: 1, or: 1 }, { hassel: 1, or: 2 }, { hassel: 1, or: 2 }] },
  moderat: { date: "2027-04-23", days: [{ or: 1, salix: 2, bjork: 1 }, { salix: 2, bjork: 2 }, { salix: 1, bjork: 3 }] },
  kraftig: { date: "2027-05-08", days: [{ salix: 1, bjork: 3 }, { salix: 1, bjork: 4 }, { bjork: 4 }] },
  ekstrem: { date: "2027-05-28", days: [{ bjork: 4, gress: 3 }, { bjork: 3, gress: 3 }, { bjork: 1, gress: 2 }] },
};

const PRESET_TIME = 7 + 40 / 60;

export function buildModel(opts: {
  regionId: string;
  region: string;
  forecast: Day[];
  chosen: NaafPollenKey[];
  preset: string | null;
  now?: Date;
}): Model {
  const now = opts.now ?? new Date();
  const preset = opts.preset ? PRESETS[opts.preset] : undefined;
  const chosen = new Set(opts.chosen);

  const toDay = (date: string, pollen: Pollen[]): DayModel => {
    const list = pollen
      .filter((p) => chosen.has(p.id))
      .map((p) => ({ id: p.id, name: p.name, level: p.distribution, label: LEVELS[p.distribution] }));
    return { date, pollen: list, max: Math.max(0, ...list.map((p) => p.level)) };
  };

  let days: DayModel[];
  if (preset) {
    const start = preset.date ?? osloDate(now);
    days = preset.days.map((values, i) =>
      toDay(
        addDays(start, i),
        POLLEN_TYPES.map((t) => {
          const d = values[t.id] ?? 0;
          return { id: t.id, name: t.name, distribution: d, description: LEVELS[d] };
        })
      )
    );
  } else {
    const today = osloDate(now);
    days = opts.forecast.filter((d) => d.date >= today).map((d) => toDay(d.date, d.pollen));
    if (!days.length) days = [toDay(today, [])];
  }

  const today = days[0];
  const active = today.pollen.filter((p) => p.level > 0).sort((a, b) => b.level - a.level);
  const source = today.pollen.map((p) => ({ id: p.id, name: p.name, distribution: p.level, description: p.label }));

  return {
    regionId: opts.regionId,
    region: opts.region,
    time: preset ? PRESET_TIME : osloHours(now),
    days,
    today,
    active,
    max: today.max,
    severity: LEVELS[today.max],
    description: describe(source),
    seed: [...today.date].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0,
  };
}

// ===========================================================================
// Colour
//
// Hues from the plants, spread so two pollen never mix to mud: hazel catkin
// gold, alder rust, willow yellow, birch leaf, meadow green, mugwort violet.

const HUE: Record<NaafPollenKey, number> = { hassel: 72, or: 40, salix: 100, bjork: 128, gress: 154, burot: 322 };

export const COLOR_NAME: Record<NaafPollenKey, string> = {
  hassel: "hasselgull",
  or: "orrust",
  salix: "seljegul",
  bjork: "bjørkelauv",
  gress: "enggrønn",
  burot: "burotlilla",
};

type Lab = [number, number, number];

function lch(l: number, c: number, h: number): Lab {
  const r = (h * Math.PI) / 180;
  return [l, c * Math.cos(r), c * Math.sin(r)];
}

function col([l, a, b]: Lab, alpha = 1): string {
  const al = alpha < 1 ? ` / ${alpha.toFixed(3)}` : "";
  return `oklab(${l.toFixed(3)} ${a.toFixed(3)} ${b.toFixed(3)}${al})`;
}

function ld(light: string, dark: string) {
  return `light-dark(${light}, ${dark})`;
}

/** Pigment: the colour of this pollen at a level, as paint. Same in light and dark. */
function pigment(id: NaafPollenKey, level: number): Lab {
  return lch(0.95 - level * 0.07, 0.03 + level * 0.04, HUE[id]);
}

/** Strong colour for small marks, readable on paper and on black. */
function ink(id: NaafPollenKey): string {
  return ld(col(lch(0.58, 0.16, HUE[id])), col(lch(0.82, 0.15, HUE[id])));
}

/** A wash for backgrounds behind text. Light stays light, dark stays dark. */
function wash(id: NaafPollenKey, level: number): string {
  const t = level / 4;
  return ld(col(lch(0.97 - t * 0.12, 0.01 + t * 0.14, HUE[id])), col(lch(0.18 + t * 0.2, 0.01 + t * 0.1, HUE[id])));
}

/** Mix labs like paint, weighted by level². */
function mixLab(items: { lab: Lab; w: number }[], fallback: Lab): Lab {
  const total = items.reduce((n, i) => n + i.w, 0);
  if (!total) return fallback;
  const out: Lab = [0, 0, 0];
  for (const { lab, w } of items) for (let k = 0; k < 3; k++) out[k] += (lab[k] * w) / total;
  return out;
}

function dayPigment(day: DayModel): Lab {
  return mixLab(
    day.pollen.filter((p) => p.level > 0).map((p) => ({ lab: pigment(p.id, p.level), w: p.level ** 2 })),
    lch(0.97, 0.008, 230)
  );
}

/** The day's mixed wash, light-dark(). */
function dayWash(day: DayModel, boost = 0): string {
  const act = day.pollen.filter((p) => p.level > 0);
  const lvl = Math.min(4, day.max + boost);
  const t = lvl / 4;
  const mix = (light: boolean) =>
    mixLab(
      act.map((p) => {
        const [, a, b] = lch(0, 1, HUE[p.id]);
        return { lab: [0, a, b] as Lab, w: p.level ** 2 };
      }),
      [0, 0, 0]
    ).map((v, i) => (i === 0 ? (light ? 0.975 - t * 0.13 : 0.17 + t * 0.2) : v * (act.length ? (light ? 0.02 + t * 0.14 : 0.015 + t * 0.075) : 0))) as Lab;
  if (!act.length) return ld(col(lch(0.975, 0.008, 235)), col(lch(0.17, 0.015, 250)));
  return ld(col(mix(true)), col(mix(false)));
}

// ===========================================================================
// Sun, season, time

const COORDS: Record<string, [number, number]> = {
  ostlandetMedOslo: [59.91, 10.75],
  sorlandet: [58.15, 8.0],
  rogaland: [58.97, 5.73],
  hordaland: [60.39, 5.32],
  sognOgFjordane: [61.45, 5.85],
  moreOgRomsdal: [62.74, 7.16],
  indreOstlandet: [61.12, 10.47],
  sentraleFjellstrokISorNorge: [61.6, 8.3],
  trondelag: [63.43, 10.39],
  nordland: [67.28, 14.4],
  troms: [69.65, 18.96],
  finnmark: [69.97, 23.27],
};

type Sun = { rise: number; set: number } | "polar-night" | "midnight-sun";

/** Sunrise and sunset in Oslo hours, NOAA's short method. Good to a few minutes. */
function sunTimes(regionId: string, date: string): Sun {
  const [lat, lon] = COORDS[regionId] ?? COORDS.ostlandetMedOslo;
  const n = dayOfYear(date);
  const rad = Math.PI / 180;
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (n + 10)) * rad;
  const B = ((2 * Math.PI) / 364) * (n - 81);
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const noon = 12 - lon / 15 - eot / 60 + osloOffset(date);
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH > 1) return "polar-night";
  if (cosH < -1) return "midnight-sun";
  const H = Math.acos(cosH) / rad / 15;
  return { rise: noon - H, set: noon + H };
}

/** UTC offset in Oslo on a date: summer time from last Sunday in March to last Sunday in October. */
function osloOffset(date: string): number {
  const y = Number(date.slice(0, 4));
  const lastSunday = (m: number) => {
    const d = new Date(Date.UTC(y, m + 1, 0));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.toISOString().slice(0, 10);
  };
  return date >= lastSunday(2) && date < lastSunday(9) ? 2 : 1;
}

/** Roughly when each pollen flies in the south-east, as day of year. */
const SEASON: Record<NaafPollenKey, { start: number; peak: [number, number]; end: number }> = {
  hassel: { start: 35, peak: [60, 85], end: 105 },
  or: { start: 55, peak: [75, 100], end: 120 },
  salix: { start: 85, peak: [105, 130], end: 145 },
  bjork: { start: 112, peak: [125, 145], end: 160 },
  gress: { start: 152, peak: [165, 200], end: 230 },
  burot: { start: 195, peak: [205, 225], end: 245 },
};

/** Later north and up in the mountains. */
const SEASON_SHIFT: Record<string, number> = {
  rogaland: -6,
  hordaland: -4,
  sorlandet: -3,
  indreOstlandet: 8,
  moreOgRomsdal: 6,
  sognOgFjordane: 4,
  sentraleFjellstrokISorNorge: 20,
  trondelag: 12,
  nordland: 22,
  troms: 32,
  finnmark: 38,
};

function season(regionId: string, id: NaafPollenKey) {
  const s = SEASON[id];
  const k = SEASON_SHIFT[regionId] ?? 0;
  return { start: s.start + k, peak: [s.peak[0] + k, s.peak[1] + k] as [number, number], end: s.end + k };
}

/** How pollen in the air usually rises and falls through a day, 0–1. */
const PEAK_HOUR: Record<NaafPollenKey, number> = { hassel: 12, or: 12, salix: 12.5, bjork: 13, gress: 15, burot: 14 };
function diurnal(id: NaafPollenKey, h: number): number {
  return 0.22 + 0.78 * Math.exp(-((h - PEAK_HOUR[id]) ** 2) / (2 * 3.2 ** 2));
}

// ===========================================================================
// Words

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function list(items: string[]) {
  // @ts-ignore: Intl.ListFormat
  return new Intl.ListFormat("nb").format(items);
}

function lower(p: P) {
  return p.name.toLowerCase();
}

function weekday(date: string) {
  return new Intl.DateTimeFormat("nb-NO", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function formatDate(date: string): string {
  return cap(
    new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(`${date}T00:00:00Z`)
    )
  );
}

function clock(h: number) {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}.${String(m % 60).padStart(2, "0")}`;
}

/** "kraftig" etc. as an adjective after a pollen name. */
function levelWord(level: number) {
  return LEVELS[level].toLowerCase();
}

function trend(m: Model): string {
  const later = m.days.slice(1);
  if (!later.length) return "";
  const better = later.find((d) => d.max < m.max);
  const worse = later.find((d) => d.max > m.max);
  if (worse && (!better || worse.date < better.date)) return `Verre fra ${weekday(worse.date)}.`;
  if (better) return `Roligere fra ${weekday(better.date)}.`;
  return m.max ? "Omtrent likt de neste dagene." : "Rolig de neste dagene også.";
}

// ===========================================================================
// Shared pieces

const BASE = `
  :root {
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    --muted: color-mix(in srgb, currentColor 62%, transparent);
    --hair: color-mix(in srgb, currentColor 14%, transparent);
    --serif: ui-serif, "New York", "Iowan Old Style", Georgia, serif;
    --round: ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body { min-height: 100dvh; }
  .screen { position: relative; display: flex; flex-direction: column; min-height: 100dvh; max-width: 40rem; margin: 0 auto; padding: calc(env(safe-area-inset-top) + 1.25rem) 1.25rem 0; }
  .place { margin: 0; font-size: 0.8125rem; color: var(--muted); }
  .grow { flex: 1; }
  .foot { display: flex; align-items: center; justify-content: space-between; padding: 0.875rem 0 calc(0.875rem + env(safe-area-inset-bottom)); font-size: 0.875rem; }
  .foot .region { display: inline-flex; align-items: center; gap: 0.375rem; }
  .foot .region::after { content: ""; width: 0.375rem; height: 0.375rem; margin-top: -0.25rem; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
  .foot a { display: inline-flex; color: inherit; padding: 0.25rem; }
  .levels { list-style: none; margin: 0; padding: 0; font-size: 0.8125rem; }
  .levels li { display: flex; align-items: center; gap: 0.5rem; padding: 0.3125rem 0; border-top: 0.5px solid var(--hair); }
  .levels li:first-child { border-top: 0; }
  .levels .n { flex: 1; }
  .levels .v { color: var(--muted); }
  .levels .pips { display: inline-flex; gap: 3px; }
  .levels .pips i { width: 5px; height: 5px; border-radius: 50%; background: var(--hair); }
  .levels .pips i.on { background: var(--c); }
  .levels li.off { color: var(--muted); }
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }

  /* Switcher between directions and presets. Not part of any design. */
  .switcher { position: fixed; z-index: 99; top: calc(env(safe-area-inset-top) + 0.5rem); right: 0.5rem; font: 500 0.75rem/1 -apple-system, system-ui, sans-serif; color: #fff; }
  .switcher summary { list-style: none; cursor: pointer; padding: 0.4rem 0.6rem; border-radius: 999px; background: #000a; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
  .switcher summary::-webkit-details-marker { display: none; }
  .switcher[open] summary { border-radius: 0.75rem 0.75rem 0 0; }
  .switcher div { display: flex; flex-wrap: wrap; gap: 0.25rem; max-width: 15rem; padding: 0.5rem; border-radius: 0 0 0.75rem 0.75rem; background: #000c; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
  .switcher a { color: #fff; text-decoration: none; padding: 0.3rem 0.5rem; border-radius: 999px; background: #fff2; }
  .switcher a[aria-current] { background: #fff; color: #000; }
`;

function Foot(m: Model) {
  return (
    <footer class="foot">
      <span class="region">{m.region}</span>
      <a href="/innstillinger">
        <Icon name="gear" size={20} />
        <span class="visually-hidden">Innstillinger</span>
      </a>
    </footer>
  );
}

function Levels(m: Model, opts: { all?: boolean } = {}) {
  const items = opts.all ? m.today.pollen : m.today.pollen.filter((p) => p.level > 0);
  if (!items.length) return null;
  return (
    <ul class="levels" aria-label="Pollentyper i dag">
      {items.map((p) => (
        <li key={p.id} class={p.level ? undefined : "off"} style={`--c: ${ink(p.id)}`}>
          <span class="n">{p.name}</span>
          <span class="v">{p.label}</span>
          <span class="pips" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <i key={i} class={i <= p.level ? "on" : undefined} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Svg(markup: string, cls = "") {
  return <div class={cls} aria-hidden="true" innerHTML={unsafeHTML(markup)} />;
}

// ===========================================================================
// The directions

export interface Direction {
  id: string;
  name: string;
  question: string;
  why: string;
  render: (m: Model) => { css: string; body: RemixNode; script?: string; bodyStyle?: string };
}

export const DIRECTIONS: Direction[] = [
  // -------------------------------------------------------------------------
  {
    id: "svaret",
    name: "Svaret",
    question: "Hva gjør jeg i dag?",
    why: "Ingen trenger et tall klokka sju. De trenger et råd, så rådet er bildet, og pollenet er markert i teksten som med en tusj.",
    render(m) {
      const advice = [
        "Pust fritt.",
        "En god dag å være ute.",
        "Ha tabletten klar.",
        "Ta tabletten før du går ut.",
        "Lukk vinduene. Ta tabletten.",
      ][m.max];
      const washes = m.active
        .slice(0, 3)
        .map((p, i) => {
          const pos = ["100% 0%", "0% 100%", "100% 100%"][i];
          return `radial-gradient(120% 70% at ${pos}, ${wash(p.id, p.level)}, transparent 70%)`;
        })
        .join(", ");
      const css = `
        body { background: ${washes ? washes + "," : ""} light-dark(#fbfaf7, #0e0e0d); background-attachment: fixed; color: light-dark(#141413, #f4f2ee); }
        .head { margin: 0; display: flex; gap: 0.5rem; align-items: center; font-size: 0.8125rem; font-weight: 600; letter-spacing: 0.02em; text-transform: uppercase; }
        .head .scale { display: inline-flex; gap: 3px; }
        .head .scale i { width: 1.25rem; height: 4px; border-radius: 2px; background: var(--hair); }
        .head .scale i.on { background: currentColor; }
        h1 { margin: 18vh 0 0; font-size: clamp(2.75rem, 13.5vw, 4.75rem); line-height: 0.95; letter-spacing: -0.035em; font-weight: 800; text-wrap: balance; }
        .why { margin: 1.5rem 0 0; font-family: var(--serif); font-size: 1.625rem; line-height: 1.28; letter-spacing: -0.01em; text-wrap: pretty; }
        .why .calm { color: var(--muted); }
        mark { color: inherit; padding: 0 0.12em; margin: 0 -0.04em; border-radius: 0.2em 0.35em 0.25em 0.3em; background: linear-gradient(to top, var(--c) var(--h), transparent var(--h)); box-decoration-break: clone; -webkit-box-decoration-break: clone; }
        .grow { min-height: 2rem; }
      `;
      const marked = (p: P) => (
        <mark key={p.id} style={`--c: ${ld(col(pigment(p.id, Math.max(2, p.level))), col(lch(0.45, 0.12, HUE[p.id])))}; --h: ${30 + p.level * 17}%`}>
          {p.name}
        </mark>
      );
      let why: RemixNode;
      if (!m.active.length) {
        why = <span class="calm">Ingen pollen i lufta i {m.region}. {trend(m)}</span>;
      } else {
        why = (
          <>
            {m.active.map((p, i) => (
              <>
                {i > 0 ? (i === m.active.length - 1 ? " og " : ", ") : ""}
                {marked(p)} {i === 0 ? `er ${levelWord(p.level)}` : levelWord(p.level)}
              </>
            ))}
            . <span class="calm">{trend(m)}</span>
          </>
        );
      }
      return {
        css,
        body: (
          <main class="screen">
            <p class="head">
              <span class="scale" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => (
                  <i key={i} class={i <= m.max ? "on" : undefined} />
                ))}
              </span>
              {m.severity}
            </p>
            <h1>{advice}</h1>
            <p class="why">{why}</p>
            <div class="grow" />
            <p class="place">{formatDate(m.today.date)}</p>
            {Foot(m)}
          </main>
        ),
      };
    },
  },

  // -------------------------------------------------------------------------
  {
    id: "dognet",
    name: "Døgnet",
    question: "Når er det best å gå ut?",
    why: "Pollen stiger og synker gjennom dagen, og lyset i Norge endrer seg enormt gjennom året. Dagen er en tidslinje fra solopp til solnedgang, med pollen som en farget dis.",
    render(m) {
      const sun = sunTimes(m.regionId, m.today.date);
      const act = m.active;
      const W = 350;
      const H = 220;
      const top = 24;
      const x = (h: number) => (h / 24) * W;
      const sumAt = (h: number, upto: number) => act.slice(0, upto).reduce((n, p) => n + p.level * diurnal(p.id, h), 0);
      const scaleMax = Math.max(4.5, ...Array.from({ length: 49 }, (_, i) => sumAt(i / 2, act.length)));
      const y = (v: number) => H - (v / scaleMax) * (H - top);

      // Good hours: no pollen above "moderat" at that hour.
      const worstAt = (h: number) => Math.max(0, ...act.map((p) => p.level * diurnal(p.id, h)));
      let before: number | null = null;
      let after: number | null = null;
      for (let h = 5; h <= 13; h += 0.25) if (worstAt(h) < 2) before = h;
      for (let h = 23; h >= 12; h -= 0.25) if (worstAt(h) < 2) after = h;
      const bad = m.max >= 3;
      const firstBad = bad ? Math.ceil((before ?? 5) + 0.25) : 0;
      const lastBad = bad ? Math.floor(after ?? 23) : 0;
      const headline =
        m.max === 0
          ? "Ren luft hele dagen."
          : m.max === 1
            ? "Fint å være ute hele dagen."
            : m.max === 2
              ? "Greit hele dagen. Mest rundt lunsj."
              : `Best ute før kl.\u00a0${firstBad} og etter kl.\u00a0${lastBad}.`;
      const nowBad = worstAt(m.time) >= 2;
      const nowLine = m.max === 0 ? "" : nowBad ? "Akkurat nå er det mye i lufta." : bad ? "Akkurat nå er lufta grei. Gå nå." : "";

      // Daylight band
      let daylight = "";
      let sunLabel = "";
      if (sun === "polar-night") {
        sunLabel = "Mørketid. Sola er under horisonten hele dagen.";
      } else if (sun === "midnight-sun") {
        daylight = `<rect x="0" y="0" width="${W}" height="${H}" class="day"/>`;
        sunLabel = "Midnattssol. Lyst hele døgnet.";
      } else {
        daylight = `<rect x="${x(sun.rise)}" y="0" width="${x(sun.set) - x(sun.rise)}" height="${H}" class="day" rx="10"/>`;
        sunLabel = `Sola står opp ${clock(sun.rise)} og går ned ${clock(sun.set)}.`;
      }
      // Bad window
      const badBand = bad
        ? `<rect x="${x(firstBad)}" y="${H + 6}" width="${x(lastBad) - x(firstBad)}" height="4" rx="2" class="badband"/>`
        : "";

      // Stacked areas, weakest on top so the strongest sits at the bottom.
      let areas = "";
      for (let i = act.length; i >= 1; i--) {
        const p = act[i - 1];
        const pts: string[] = [];
        for (let k = 0; k <= 96; k++) {
          const h = k / 4;
          pts.push(`${x(h).toFixed(1)},${y(sumAt(h, i)).toFixed(1)}`);
        }
        const id = `g${p.id}`;
        areas += `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${ink(p.id)};stop-opacity:.95"/><stop offset="1" style="stop-color:${ink(p.id)};stop-opacity:.35"/></linearGradient></defs>`;
        areas += `<path d="M0,${H} L${pts.join(" L")} L${W},${H} Z" fill="url(#${id})"/>`;
      }
      const flat = act.length ? "" : `<line x1="0" x2="${W}" y1="${H - 1}" y2="${H - 1}" class="flat"/>`;
      const ticks = [0, 6, 12, 18, 24]
        .map((h) => `<text x="${Math.min(W - 8, Math.max(8, x(h)))}" y="${H + 26}" class="tick">${String(h % 24).padStart(2, "0")}</text>`)
        .join("");
      const nowX = x(m.time);
      const now = `<line x1="${nowX}" x2="${nowX}" y1="6" y2="${H}" class="now"/><circle cx="${nowX}" cy="${y(sumAt(m.time, act.length))}" r="5" class="nowdot"/><text x="${nowX + 6}" y="16" class="nowlabel">Nå ${clock(m.time)}</text>`;
      const svg = `<svg viewBox="0 -4 ${W} ${H + 34}" width="100%">${daylight}${areas}${flat}${badBand}${now}${ticks}</svg>`;

      const css = `
        body { background: ${dayWash(m.today)}; color: light-dark(#121417, #eef1f4); }
        h1 { margin: 12vh 0 0; font-size: clamp(2.25rem, 10.5vw, 3.25rem); line-height: 1; letter-spacing: -0.03em; font-weight: 750; text-wrap: balance; }
        .now-line { margin: 0.75rem 0 0; font-size: 1.0625rem; }
        .chart { margin: 2.25rem -0.25rem 0; }
        .chart svg { display: block; overflow: visible; }
        .chart .day { fill: light-dark(#ffffffaa, #ffffff12); }
        .chart .now { stroke: currentColor; stroke-width: 1.5; stroke-dasharray: 2 3; }
        .chart .nowdot { fill: currentColor; stroke: light-dark(#fff, #000); stroke-width: 2; }
        .chart .nowlabel { fill: currentColor; font-size: 11px; font-weight: 600; }
        .chart .tick { fill: currentColor; opacity: 0.55; font-size: 11px; text-anchor: middle; font-variant-numeric: tabular-nums; }
        .chart .flat { stroke: currentColor; opacity: 0.25; stroke-width: 2; }
        .chart .badband { fill: currentColor; opacity: 0.75; }
        .sun { margin: 0.75rem 0 0; font-size: 0.8125rem; color: var(--muted); }
        .levels { margin-top: 1.25rem; }
      `;
      return {
        css,
        body: (
          <main class="screen">
            <p class="place">{formatDate(m.today.date)}</p>
            <h1>{headline}</h1>
            {nowLine && <p class="now-line">{nowLine}</p>}
            {Svg(svg, "chart")}
            <p class="sun">
              {sunLabel} {m.max ? "Kurven viser hvordan pollen pleier å stige og synke gjennom dagen." : ""}
            </p>
            <div class="grow" />
            {Levels(m)}
            {Foot(m)}
          </main>
        ),
      };
    },
  },

  // -------------------------------------------------------------------------
  {
    id: "utsikten",
    name: "Utsikten",
    question: "Blir det bedre?",
    why: "Varselet har tre dager. Du står i dag, nederst, og ser innover i landskapet: det som er lenger unna er mindre og blekere, som fjell i dis.",
    render(m) {
      const days = m.days.slice(0, 3);
      // Layers from far (top) to near (bottom).
      const W = 400;
      const layers = [...days].reverse();
      const heights = [0.13, 0.2, 0.42].slice(3 - layers.length);
      const fade = [0.62, 0.36, 0].slice(3 - layers.length);
      const sky = (light: boolean) => (light ? lch(0.96, 0.02, 235) : lch(0.16, 0.025, 255));
      const layerColor = (d: DayModel, f: number, light: boolean) => {
        const pig = dayPigment(d);
        const base: Lab = light ? pig : [0.2 + (0.97 - pig[0]) * 0.9, pig[1] * 0.9, pig[2] * 0.9];
        const s = sky(light);
        return col([base[0] * (1 - f) + s[0] * f, base[1] * (1 - f) + s[1] * f, base[2] * (1 - f) + s[2] * f]);
      };
      // Mountain ridges: a few overlapping sines, with peaks sharpened.
      const ridge = (seed: number, amp: number, w = W) => {
        const r = rng(seed);
        const waves = [0, 1, 2].map((k) => ({ f: (1.2 + r() * 1.6) * (k + 1), ph: r() * 6.28, a: 1 / (k + 1.3) }));
        const pts: string[] = [];
        for (let i = 0; i <= 60; i++) {
          const t = i / 60;
          let v = 0;
          for (const wv of waves) v += wv.a * Math.sin(t * wv.f * Math.PI + wv.ph);
          v = 1 - Math.pow(Math.abs(v) / 1.6, 0.8) * Math.sign(v) * 0.5 - 0.5;
          pts.push(`${(t * w).toFixed(1)},${(8 + v * (amp + 8)).toFixed(1)}`);
        }
        return `M${pts.join(" L")}`;
      };
      const label = (d: DayModel, i: number) => (i === 0 ? "I dag" : i === 1 ? "I morgen" : cap(weekday(d.date)));
      const css = `
        body { background: ${ld(col(sky(true)), col(sky(false)))}; color: light-dark(#14161a, #eef0f3); }
        .screen { padding-left: 0; padding-right: 0; }
        .sky { padding: 0 1.25rem; flex: 1; display: flex; flex-direction: column; }
        h1 { margin: 5vh 0 0; font-size: clamp(2.125rem, 10vw, 3.25rem); line-height: 1; letter-spacing: -0.03em; font-weight: 780; text-wrap: balance; }
        h1 span { display: block; color: var(--muted); font-weight: 600; }
        .layer { position: relative; margin-top: -1px; }
        .layer .ridge svg { display: block; width: 100%; height: 4.5rem; margin-bottom: -1px; }
        .layer + .layer .ridge { margin-top: -2.75rem; position: relative; }
        .layer .fill { position: relative; }
        .layer .fill { padding: 0.25rem 1.25rem 0.75rem; display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
        .layer .d { font-weight: 650; font-size: 0.9375rem; }
        .layer .s { font-size: 0.875rem; }
        .layer.far .fill, .layer.mid .fill { color: light-dark(#14161acc, #eef0f3cc); }
        .layer.near .fill { flex-direction: column; align-items: stretch; padding-bottom: 0; }
        .layer.near .row { display: flex; justify-content: space-between; align-items: baseline; }
        .layer.near .d { font-size: 1.0625rem; }
        .near .levels { margin-top: 0.75rem; }
        .near .levels li { border-color: light-dark(#0001, #fff1); }
        .near .foot { margin-top: 0.5rem; }
      `;
      const names = ["far", "mid", "near"].slice(3 - layers.length);
      return {
        css,
        body: (
          <main class="screen">
            <div class="sky">
              <p class="place">{m.region}</p>
              <h1>
                {m.max ? `${m.severity} i dag.` : "Ren luft i dag."}
                <span>{trend(m) || " "}</span>
              </h1>
              <div class="grow" />
            </div>
            {layers.map((d, li) => {
              const i = days.length - 1 - li;
              const f = fade[li];
              const fillL = layerColor(d, f, true);
              const fillD = layerColor(d, f, false);
              const fill = ld(fillL, fillD);
              const amp = [30, 40, 52][li + (3 - layers.length)];
              const svg = `<svg viewBox="0 0 ${W} 72" preserveAspectRatio="none"><path d="${ridge(m.seed + li * 97, amp)} L${W},72 L0,72 Z" style="fill:${fill}"/></svg>`;
              return (
                <section key={d.date} class={`layer ${names[li]}`} style={`--fill: ${fill}`}>
                  {Svg(svg, "ridge")}
                  <div class="fill" style={`background: ${fill}; ${i === 0 ? "min-height: 38vh;" : `min-height: ${heights[li] * 40}vh;`}`}>
                    {i === 0 ? (
                      <>
                        <div class="row">
                          <span class="d">{label(d, i)}</span>
                          <span class="s">{m.severity}</span>
                        </div>
                        <p class="place" style="margin-top: 0.25rem">{m.description}</p>
                        <div class="grow" />
                        {Levels(m)}
                        {Foot(m)}
                      </>
                    ) : (
                      <>
                        <span class="d">{label(d, i)}</span>
                        <span class="s">{LEVELS[d.max]}</span>
                      </>
                    )}
                  </div>
                </section>
              );
            })}
          </main>
        ),
      };
    },
  },

  // -------------------------------------------------------------------------
  {
    id: "aret",
    name: "Året",
    question: "Er det kommet, eller er det snart over?",
    why: "Det meste av året er svaret «ikke ennå». Pollenåret i Norge er kort og hardt, så hele året vises som en ring, og i dag er en viser som treffer det som blomstrer.",
    render(m) {
      const doy = dayOfYear(m.today.date);
      const year = Number(m.today.date.slice(0, 4));
      const days = isLeap(year) ? 366 : 365;
      const chosen = m.today.pollen.length ? m.today.pollen : [];
      const R = 158;
      const C = 170;
      const ang = (d: number) => (d / days) * 2 * Math.PI - Math.PI / 2;
      const pt = (d: number, r: number) => [C + r * Math.cos(ang(d)), C + r * Math.sin(ang(d))];
      const arc = (a: number, b: number, r: number) => {
        const [x1, y1] = pt(a, r);
        const [x2, y2] = pt(b, r);
        const large = b - a > days / 2 ? 1 : 0;
        return `M${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`;
      };
      let tracks = "";
      chosen.forEach((p, i) => {
        const r = R - 24 - i * 11;
        const s = season(m.regionId, p.id);
        tracks += `<circle cx="${C}" cy="${C}" r="${r}" class="track"/>`;
        tracks += `<path d="${arc(s.start, s.end, r)}" style="stroke:${ink(p.id)}" class="season"/>`;
        tracks += `<path d="${arc(s.peak[0], s.peak[1], r)}" style="stroke:${ink(p.id)}" class="peak"/>`;
        if (p.level > 0) {
          const [hx, hy] = pt(doy, r);
          tracks += `<circle cx="${hx}" cy="${hy}" r="${4 + p.level * 2.2}" style="fill:${ink(p.id)}" class="hit"/>`;
        }
      });
      const months = "JFMAMJJASOND"
        .split("")
        .map((l, i) => {
          const mid = dayOfYear(`${year}-${String(i + 1).padStart(2, "0")}-15`);
          const [tx, ty] = pt(mid, R);
          return `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" class="month">${l}</text>`;
        })
        .join("");
      const [hx1, hy1] = pt(doy, R - 13);
      const [hx0, hy0] = pt(doy, R - 24 - (chosen.length - 1) * 11 - 9);
      const hand = `<line x1="${hx0}" y1="${hy0}" x2="${hx1}" y2="${hy1}" class="hand"/><circle cx="${hx1}" cy="${hy1}" r="3.5" class="handdot"/>`;
      const svg = `<svg viewBox="0 0 ${C * 2} ${C * 2}" width="100%">${tracks}${hand}${months}</svg>`;

      // Words in the middle.
      let big: string;
      let small: string;
      if (m.active.length) {
        const w = m.active[0];
        const s = season(m.regionId, w.id);
        const left = Math.max(1, Math.round((s.end - doy) / 7));
        big = w.level >= 3 ? `${w.name} på topp` : `${w.name} er i gang`;
        small = doy > s.peak[1] ? `Snart over, ca. ${left} ${left === 1 ? "uke" : "uker"} igjen.` : `Varer ca. ${left} uker til.`;
      } else {
        // Next season among the chosen pollen.
        const next = chosen
          .map((p) => {
            const s = season(m.regionId, p.id);
            const d = s.start > doy ? s.start - doy : s.start + days - doy;
            return { p, d, inSeason: doy >= s.start && doy <= s.end };
          })
          .sort((a, b) => a.d - b.d)[0];
        big = "Pollenfritt";
        if (!next) small = "";
        else if (next.inSeason) small = `${next.p.name} har sesong nå, men ingenting i lufta i dag.`;
        else {
          const weeks = Math.round(next.d / 7);
          small = weeks <= 1 ? `${next.p.name} kan starte når som helst.` : `${next.p.name} starter om ca. ${weeks} uker.`;
        }
      }
      const winter = !m.active.length && (doy < 45 || doy > 260);
      const bg = winter ? ld(col(lch(0.965, 0.012, 240)), col(lch(0.15, 0.02, 260))) : dayWash(m.today);
      const css_ = `
        body { background: ${bg}; color: light-dark(#141619, #eef0f2); }
        .ring { position: relative; margin: 0 -0.5rem; }
        .ring svg { display: block; }
        .ring .track { fill: none; stroke: var(--hair); stroke-width: 6; stroke-linecap: round; }
        .ring .season { fill: none; stroke-width: 6; stroke-linecap: round; opacity: 0.35; }
        .ring .peak { fill: none; stroke-width: 6; stroke-linecap: round; opacity: 0.85; }
        .ring .hit { stroke: light-dark(#fff, #000); stroke-width: 2.5; }
        .ring .hand { stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
        .ring .handdot { fill: currentColor; }
        .ring .month { fill: currentColor; opacity: 0.5; font-size: 11px; font-weight: 600; text-anchor: middle; dominant-baseline: middle; }
        .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 32%; pointer-events: none; }
        .center b { font-size: clamp(1.25rem, 6vw, 1.75rem); line-height: 1.05; text-wrap: balance; letter-spacing: -0.02em; font-weight: 750; }
        .center span { margin-top: 0.375rem; font-size: 0.8125rem; color: var(--muted); line-height: 1.3; }
        .key { display: flex; flex-wrap: wrap; gap: 0.25rem 0.875rem; margin: 1rem 0 0; padding: 0; list-style: none; font-size: 0.8125rem; justify-content: center; }
        .key li { display: inline-flex; align-items: center; gap: 0.375rem; }
        .key li::before { content: ""; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--c); opacity: var(--o); }
        .key .lv { color: var(--muted); }
      `;
      return {
        css: css_,
        body: (
          <main class="screen">
            <p class="place">{formatDate(m.today.date)}</p>
            <div class="grow" />
            <div class="ring">
              {Svg(svg)}
              <div class="center">
                <b>{big}</b>
                <span>{small}</span>
              </div>
            </div>
            <ul class="key" aria-label="Pollentyper i dag">
              {chosen.map((p) => (
                <li key={p.id} style={`--c: ${ink(p.id)}; --o: ${p.level ? 1 : 0.35}`}>
                  {p.name}
                  {p.level ? <span class="lv">{p.label.toLowerCase()}</span> : null}
                </li>
              ))}
            </ul>
            <div class="grow" />
            {Foot(m)}
          </main>
        ),
      };
    },
  },

  // -------------------------------------------------------------------------
  {
    id: "farge",
    name: "Dagens farge",
    question: "Hvordan er dagen?",
    why: "Hvis fargen skal bære budskapet, kan fargen være selve tingen. Hver dag får en fargeprøve blandet av pollenet, med navn og oppskrift som på en malingsprøve.",
    render(m) {
      const pig = dayPigment(m.today);
      const dom = m.active[0];
      const second = m.active[1];
      const adj = ["", "Blek", "Klar", "Dyp", "Mettet"][m.max];
      const name = dom
        ? `${adj} ${COLOR_NAME[dom.id]}${second && second.level >= 2 ? ` med ${COLOR_NAME[second.id]}` : ""}`
        : "Klar luft";
      const code = `PV ${m.today.date.slice(5).replace("-", "")}-${m.max}`;
      // The chip: the mix, with each pollen bleeding in from its own corner.
      const blooms = m.active
        .map((p, i) => {
          const at = ["15% 10%", "90% 85%", "85% 15%", "10% 90%"][i % 4];
          return `radial-gradient(70% 55% at ${at}, ${col(pigment(p.id, Math.min(4, p.level + 0.6)), 0.85)}, transparent)`;
        })
        .join(", ");
      const textOnChip = pig[0] > 0.66 ? "#151515" : "#fbfaf7";
      const css_ = `
        body { background: light-dark(#efede8, #0b0b0b); color: light-dark(#151515, #f1efea); }
        .chip { margin-top: 1rem; display: flex; flex-direction: column; flex: 1; border-radius: 0.375rem; overflow: hidden; background: light-dark(#fffefb, #1a1a19); box-shadow: 0 0 0 0.5px #0002, 0 12px 32px -12px #0004; }
        .swatch { flex: 1; min-height: 42vh; position: relative; background: ${blooms ? blooms + "," : ""} ${m.active.length ? col(pig) : ld(col(pig), col(lch(0.27, 0.02, 245)))}; color: ${m.active.length ? textOnChip : "inherit"}; }
        .swatch::after { content: ""; position: absolute; inset: 0; opacity: 0.22; mix-blend-mode: soft-light; background-image: url("data:image/svg+xml,${encodeURIComponent(
          "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"
        )}"); }
        .swatch .sev { position: absolute; left: 1.25rem; bottom: 1rem; font-size: 0.8125rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; opacity: 0.8; }
        .label { padding: 1rem 1.25rem 1.125rem; }
        .label .k { margin: 0; font-size: 0.6875rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); display: flex; justify-content: space-between; }
        .label h1 { margin: 0.25rem 0 0; font-family: var(--serif); font-weight: 500; font-size: 1.875rem; line-height: 1.1; letter-spacing: -0.01em; }
        .recipe { list-style: none; margin: 0.875rem 0 0; padding: 0.75rem 0 0; border-top: 0.5px solid var(--hair); font-size: 0.875rem; display: grid; gap: 0.375rem; }
        .recipe li { display: flex; align-items: center; gap: 0.625rem; }
        .recipe .sw { width: 1.125rem; height: 1.125rem; border-radius: 3px; background: var(--c); box-shadow: inset 0 0 0 0.5px #0002; }
        .recipe .q { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }
        .desc { margin: 0.875rem 0 0; font-size: 0.8125rem; color: var(--muted); }
      `;
      return {
        css: css_,
        body: (
          <main class="screen">
            <p class="place">{formatDate(m.today.date)}</p>
            <article class="chip">
              <div class="swatch">
                <span class="sev">{m.severity}</span>
              </div>
              <div class="label">
                <p class="k">
                  <span>Dagens farge</span>
                  <span>{code}</span>
                </p>
                <h1>{name}</h1>
                <ul class="recipe" aria-label="Oppskrift">
                  {m.active.length ? (
                    m.active.map((p) => (
                      <li key={p.id} style={`--c: ${col(pigment(p.id, Math.max(p.level, 2)))}`}>
                        <span class="sw" />
                        {p.name}
                        <span class="q">
                          {p.level} {p.level === 1 ? "del" : "deler"} · {p.label.toLowerCase()}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li style={`--c: ${col(pig)}`}>
                      <span class="sw" />
                      Ingen pollen
                      <span class="q">0 deler</span>
                    </li>
                  )}
                </ul>
                <p class="desc">{trend(m)}</p>
              </div>
            </article>
            {Foot(m)}
          </main>
        ),
      };
    },
  },

  // -------------------------------------------------------------------------
  {
    id: "ruta",
    name: "Støv på ruta",
    question: "Hvordan ser det ut ute?",
    why: "I mai ligger det gult støv på bilen og vinduskarmen. Skjermen er en rute med dagens pollen på, ordet er skrevet med fingeren i støvet, og du kan tørke det bort. Om vinteren er det rim.",
    render(m) {
      const doy = dayOfYear(m.today.date);
      const winter = doy < 75 || doy > 300;
      const grains = m.active.map((p) => ({
        light: col(lch(0.8, 0.16, HUE[p.id])),
        deep: col(lch(0.62, 0.15, HUE[p.id])),
        w: p.level ** 2,
      }));
      const film = m.active.length ? col(dayPigment(m.today)) : "";
      const word = m.max ? m.severity.toLowerCase() : winter ? "rim" : "ren luft";
      const data = {
        max: m.max,
        grains,
        film,
        word,
        frost: !m.active.length && winter,
        seed: m.seed,
      };
      const outside = winter
        ? `radial-gradient(50% 30% at 25% 90%, light-dark(#41566e, #0d1826), transparent), radial-gradient(50% 30% at 80% 85%, light-dark(#4d6580, #101d2e), transparent), linear-gradient(light-dark(#7f9bb8, #081120), light-dark(#b6c8da, #18263a))`
        : `radial-gradient(40% 30% at 20% 80%, light-dark(#9fc58a, #1f3a24), transparent), radial-gradient(45% 35% at 85% 75%, light-dark(#b7d39a, #26402a), transparent), radial-gradient(30% 25% at 55% 95%, light-dark(#7fae73, #183020), transparent), linear-gradient(light-dark(#bfe0f5, #0b1830) 0%, light-dark(#e9f4fb, #1b2d45) 70%)`;
      const css_ = `
        body { background: light-dark(#f3efe8, #121212); color: light-dark(#191714, #f0ede8); }
        .screen { padding: 0; max-width: none; }
        .glass { position: relative; flex: 1; min-height: 62vh; overflow: hidden; background: ${outside}; touch-action: none; }
        .glass canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
        .glass .glare { position: absolute; inset: 0; background: linear-gradient(115deg, transparent 30%, #ffffff22 42%, transparent 48%, transparent 60%, #ffffff14 64%, transparent 70%); pointer-events: none; }
        .glass .place { position: absolute; top: calc(env(safe-area-inset-top) + 1.25rem); left: 1.25rem; color: light-dark(#1c2633bb, #e5ecf3bb); }
        .glass .hint { position: absolute; bottom: 0.875rem; left: 0; right: 0; text-align: center; font-size: 0.75rem; color: light-dark(#1c2633aa, #e5ecf3aa); }
        .sill { position: relative; padding: 1.125rem 1.25rem 0; background: light-dark(#f8f5ef, #1b1a19); box-shadow: 0 -1px 0 light-dark(#0000001a, #ffffff14), 0 -10px 16px -10px #0004; }
        .sill h1 { margin: 0; font-size: 1.375rem; letter-spacing: -0.015em; font-weight: 700; }
        .sill p.d { margin: 0.25rem 0 0.75rem; font-size: 0.9375rem; color: var(--muted); }
      `;
      const script = `
(function () {
  var D = ${JSON.stringify(data)};
  var glass = document.querySelector(".glass");
  var cv = glass.querySelector("canvas");
  var ctx = cv.getContext("2d");
  var dark = matchMedia("(prefers-color-scheme: dark)").matches;
  var s = D.seed || 1;
  function rnd() { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }
  var total = D.grains.reduce(function (n, g) { return n + g.w; }, 0);
  function pick() { var r = rnd() * total; for (var i = 0; i < D.grains.length; i++) { r -= D.grains[i].w; if (r <= 0) return D.grains[i]; } return D.grains[0]; }
  var W, H, dpr;
  function grain(x, y) {
    var g = pick();
    var big = rnd() < 0.08;
    ctx.globalAlpha = big ? 0.5 : 0.35 + rnd() * 0.5;
    ctx.fillStyle = rnd() < 0.5 ? g.light : g.deep;
    ctx.beginPath(); ctx.arc(x, y, (big ? 1.4 + rnd() * 1.6 : 0.4 + rnd() * 0.9) * dpr, 0, 6.283); ctx.fill();
  }
  function paint() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.width = glass.clientWidth * dpr; H = cv.height = glass.clientHeight * dpr;
    ctx.globalCompositeOperation = "source-over";
    s = D.seed || 1;
    if (D.max > 0) {
      // A film of the day's colour, thicker towards the bottom where dust settles.
      var f = ctx.createLinearGradient(0, 0, 0, H);
      var a = 0.1 + D.max * 0.1;
      f.addColorStop(0, "transparent");
      ctx.globalAlpha = 1;
      f.addColorStop(0.35, D.film.replace(")", " / " + (a * 0.7).toFixed(2) + ")"));
      f.addColorStop(1, D.film.replace(")", " / " + Math.min(0.9, a * 1.5).toFixed(2) + ")"));
      ctx.fillStyle = f; ctx.fillRect(0, 0, W, H);
      var n = Math.round((W * H) / (dpr * dpr) * 0.004 * D.max * D.max);
      for (var i = 0; i < n; i++) { var yy = Math.pow(rnd(), 0.6) * H; grain(rnd() * W, yy); }
    } else {
      // Frost in winter, a breath of mist otherwise.
      ctx.globalAlpha = 1;
      var g = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.15, W / 2, H * 0.45, Math.max(W, H) * 0.75);
      var c = dark ? "200,215,235" : "255,255,255";
      g.addColorStop(0, "rgba(" + c + "," + (D.frost ? 0.25 : 0.2) + ")");
      g.addColorStop(1, "rgba(" + c + "," + (D.frost ? 0.85 : 0.5) + ")");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (D.frost) {
        ctx.strokeStyle = "rgba(" + c + ",0.9)";
        for (var k = 0; k < 220; k++) {
          var edge = rnd() * 4 | 0, x = edge % 2 ? rnd() * W : (edge ? W : 0), y = edge % 2 ? (edge === 1 ? 0 : H) : rnd() * H;
          var ang = Math.atan2(H / 2 - y, W / 2 - x) + (rnd() - 0.5) * 1.4, len = (20 + rnd() * 90) * dpr;
          fern(x, y, ang, len, 3);
        }
      }
    }
    write();
  }
  function fern(x, y, a, len, depth) {
    if (depth <= 0 || len < 4) return;
    var x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    ctx.globalAlpha = 0.25 + depth * 0.12; ctx.lineWidth = depth * 0.45 * dpr;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
    for (var t = 0.3; t < 1; t += 0.25) {
      var bx = x + (x2 - x) * t, by = y + (y2 - y) * t;
      fern(bx, by, a + 0.7, len * 0.35, depth - 1); fern(bx, by, a - 0.7, len * 0.35, depth - 1);
    }
  }
  function write() {
    var size = Math.min(W * 0.92 / Math.max(3.2, D.word.length * 0.6), H * 0.32);
    ctx.save();
    ctx.translate(W * 0.5, H * 0.46); ctx.rotate(-0.06);
    ctx.font = "800 " + size + "px ui-rounded, 'SF Pro Rounded', -apple-system, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineCap = "round";
    // Dust pushed aside by the finger gathers at the edges.
    if (D.max > 0) {
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.55;
      ctx.strokeStyle = D.film; ctx.lineWidth = size * 0.09; ctx.strokeText(D.word, 0, 0);
    } else {
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 0.6;
      ctx.strokeStyle = dark ? "rgb(200,215,235)" : "#fff"; ctx.lineWidth = size * 0.07; ctx.strokeText(D.word, 0, 0);
    }
    ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1;
    ctx.fillText(D.word, 0, 0);
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  }
  paint();
  var t; addEventListener("resize", function () { clearTimeout(t); t = setTimeout(paint, 150); });
  // Wipe with a finger.
  var last = null;
  function wipe(e) {
    var r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr;
    ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1; ctx.lineCap = "round"; ctx.lineWidth = 34 * dpr;
    ctx.beginPath(); ctx.moveTo(last ? last[0] : x, last ? last[1] : y); ctx.lineTo(x, y); ctx.stroke();
    ctx.globalCompositeOperation = "source-over"; last = [x, y];
  }
  cv.addEventListener("pointerdown", function (e) { last = null; wipe(e); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", function (e) { if (e.buttons) wipe(e); });
  cv.addEventListener("pointerup", function () { last = null; });
  // New dust keeps settling while you look.
  if (D.max > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setInterval(function () { for (var i = 0; i < D.max * D.max * 2; i++) grain(Math.random() * W, Math.pow(Math.random(), 0.6) * H); }, 120);
  }
})();`;
      return {
        css: css_,
        body: (
          <main class="screen">
            <div class="glass">
              <canvas aria-hidden="true" />
              <div class="glare" />
              <p class="place">{formatDate(m.today.date)}</p>
              <p class="hint" aria-hidden="true">
                {m.max ? "Tørk med fingeren" : ""}
              </p>
            </div>
            <section class="sill">
              <h1>{m.max ? `${m.severity} spredning` : "Ingen pollen i lufta"}</h1>
              <p class="d">
                {m.description} {trend(m)}
              </p>
              {Levels(m)}
              {Foot(m)}
            </section>
          </main>
        ),
        script,
      };
    },
  },
];

// ===========================================================================
// Pages

function Doc(handle: Handle<{ title: string; css: string; bodyStyle?: string; children?: RemixNode }>) {
  return () => (
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
        <title>{handle.props.title}</title>
        <style innerHTML={unsafeHTML(BASE + handle.props.css)} />
      </head>
      <body style={handle.props.bodyStyle}>{handle.props.children}</body>
    </html>
  );
}

export function DirectionPage(
  handle: Handle<{ direction: Direction; index: number; model: Model; preset: string | null; clean: boolean }>
) {
  return () => {
    const { direction, index, model, preset, clean } = handle.props;
    const { css, body, script, bodyStyle } = direction.render(model);
    const q = preset ? `?data=${preset}` : "";
    return (
      <Doc title={`${direction.name} – retninger`} css={css} bodyStyle={bodyStyle}>
        {body}
        {script && <script innerHTML={unsafeHTML(script)} />}
        {!clean && (
          <details class="switcher">
            <summary>
              {index + 1}/{DIRECTIONS.length} {direction.name}
              {preset ? ` · ${preset}` : ""}
            </summary>
            <div>
              <a href={`/retninger${q}`}>Alle</a>
              {DIRECTIONS.map((d) => (
                <a key={d.id} href={`/retninger/${d.id}${q}`} aria-current={d.id === direction.id ? "true" : undefined}>
                  {d.name}
                </a>
              ))}
            </div>
            <div>
              <a href={`/retninger/${direction.id}`} aria-current={!preset ? "true" : undefined}>
                mock
              </a>
              {Object.keys(PRESETS).map((p) => (
                <a key={p} href={`/retninger/${direction.id}?data=${p}`} aria-current={preset === p ? "true" : undefined}>
                  {p}
                </a>
              ))}
            </div>
          </details>
        )}
      </Doc>
    );
  };
}

const INDEX_CSS = `
  body { background: light-dark(#f1efea, #0d0d0d); color: light-dark(#151515, #efede8); }
  .index { max-width: 84rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
  .index h1 { margin: 0; font-size: 2rem; letter-spacing: -0.02em; }
  .index > p { max-width: 42rem; color: var(--muted); margin: 0.5rem 0 1.25rem; }
  .presets { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 2rem; font-size: 0.875rem; }
  .presets a { padding: 0.3rem 0.8rem; border-radius: 999px; background: light-dark(#fff, #222); color: inherit; text-decoration: none; }
  .presets a[aria-current] { background: CanvasText; color: Canvas; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 2.5rem 1.25rem; }
  .grid a { color: inherit; text-decoration: none; }
  .frame { position: relative; aspect-ratio: 390 / 844; border-radius: 1.5rem; overflow: hidden; box-shadow: 0 0 0 1px #0001, 0 10px 30px -10px #0004; }
  .frame iframe { position: absolute; top: 0; left: 0; width: 390px; height: 844px; border: 0; transform-origin: 0 0; pointer-events: none; }
  .grid h2 { margin: 0.875rem 0 0; font-size: 1.0625rem; }
  .grid .q { margin: 0.125rem 0 0; font-family: var(--serif); font-style: italic; }
  .grid .w { margin: 0.375rem 0 0; font-size: 0.8125rem; color: var(--muted); }
`;

const INDEX_SCRIPT = `
  function fit() { document.querySelectorAll(".frame").forEach(function (f) { f.querySelector("iframe").style.transform = "scale(" + f.clientWidth / 390 + ")"; }); }
  fit(); addEventListener("resize", fit);
`;

export function DirectionIndex(handle: Handle<{ preset: string | null }>) {
  return () => {
    const { preset } = handle.props;
    const q = preset ? `data=${preset}` : "";
    return (
      <Doc title="Retninger – Pollenvarsel" css={INDEX_CSS}>
        <main class="index">
          <h1>Seks retninger for forsiden</h1>
          <p>
            Hver retning starter med et spørsmål du har når du ser på telefonen om morgenen, og svarer på det med farge.
            Pollenet har hver sin farge, nivået bestemmer styrken, og fargene blandes. Bytt data for å se en rolig og en
            tung dag. Hver variant har en ekte dato for sin type dag, så sesong og soltider stemmer.
          </p>
          <nav class="presets">
            <a href="/retninger" aria-current={!preset ? "true" : undefined}>
              mock
            </a>
            {Object.keys(PRESETS).map((p) => (
              <a key={p} href={`/retninger?data=${p}`} aria-current={preset === p ? "true" : undefined}>
                {p}
              </a>
            ))}
          </nav>
          <div class="grid">
            {DIRECTIONS.map((d, i) => (
              <a key={d.id} href={`/retninger/${d.id}${q ? `?${q}` : ""}`}>
                <div class="frame">
                  <iframe src={`/retninger/${d.id}?ren${q ? `&${q}` : ""}`} loading="lazy" tabIndex={-1} title={d.name} />
                </div>
                <h2>
                  {i + 1}. {d.name}
                </h2>
                <p class="q">«{d.question}»</p>
                <p class="w">{d.why}</p>
              </a>
            ))}
          </div>
        </main>
        <script innerHTML={unsafeHTML(INDEX_SCRIPT)} />
      </Doc>
    );
  };
}

// ===========================================================================
// Helpers

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function osloDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function osloHours(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") + get("minute") / 60;
}

function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

function dayOfYear(date: string): number {
  const y = Number(date.slice(0, 4));
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
}

function isLeap(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}
