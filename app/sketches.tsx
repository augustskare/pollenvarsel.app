// Design sketches for the home screen, at /skisser. Not for merging.
//
// Each selected pollen gets a colour whose strength follows its level (0–4).
// Together they make the background, which tells the day's severity at a
// glance. Per-pollen values stay small, at the bottom.
//
// ?data=ingen|lav|moderat|kraftig|ekstrem swaps the mock forecast for a preset,
// so every sketch can be seen from a clear day to a bad one. ?ren hides the
// sketch switcher (for screenshots).

import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { describe, LEVELS, POLLEN_TYPES, type Day, type NaafPollenKey, type Pollen } from "./naaf.ts";

// ---------------------------------------------------------------------------
// Model

export interface SketchPollen {
  id: NaafPollenKey;
  name: string;
  level: number;
  label: string;
  /** Colour for this pollen at its level, light-dark() */
  color: string;
  /** Same hue, always fairly strong, for small marks like dots and text. */
  ink: string;
}

export interface SketchModel {
  region: string;
  date: string;
  pollen: SketchPollen[];
  /** Highest level, 0–4 */
  max: number;
  /** Sum of levels over the most there could be, 0–1 */
  load: number;
  severity: string;
  description: string;
  /** The pollen colours mixed by level, soft and strong, light-dark() */
  mix: string;
  mixStrong: string;
  seed: number;
}

export const PRESETS: Record<string, Partial<Record<NaafPollenKey, number>>> = {
  ingen: {},
  lav: { or: 1, salix: 1 },
  moderat: { or: 1, salix: 2, bjork: 2 },
  kraftig: { or: 1, salix: 2, bjork: 3, gress: 1 },
  ekstrem: { salix: 3, bjork: 4, gress: 4, burot: 2 },
};

export function buildModel(
  region: string,
  today: Day | undefined,
  chosen: NaafPollenKey[],
  preset: string | null
): SketchModel {
  const values = preset && PRESETS[preset];
  const date = today?.date ?? new Date().toISOString().slice(0, 10);
  const source: Pollen[] = values
    ? POLLEN_TYPES.map((t) => {
        const d = values[t.id] ?? 0;
        return { id: t.id, name: t.name, distribution: d, description: LEVELS[d] };
      })
    : (today?.pollen ?? []);
  const selected = source.filter((p) => chosen.includes(p.id));

  const pollen = selected.map((p) => ({
    id: p.id,
    name: p.name,
    level: p.distribution,
    label: LEVELS[p.distribution],
    color: pollenColor(p.id, p.distribution),
    ink: inkColor(p.id),
  }));
  const max = Math.max(0, ...pollen.map((p) => p.level));
  const sum = pollen.reduce((n, p) => n + p.level, 0);

  return {
    region,
    date,
    pollen,
    max,
    load: pollen.length ? sum / (4 * pollen.length) : 0,
    severity: LEVELS[max],
    description: describe(selected),
    mix: mixColor(pollen, false),
    mixStrong: mixColor(pollen, true),
    seed: [...date].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) >>> 0,
  };
}

// ---------------------------------------------------------------------------
// Colour
//
// Hues loosely from the plants: hazel catkins amber, alder rust, willow
// catkin yellow, birch leaf lime, grass green, mugwort grey-violet.

const HUE: Record<NaafPollenKey, number> = {
  hassel: 70,
  or: 35,
  salix: 98,
  bjork: 128,
  gress: 150,
  burot: 318,
};

// [lightness, chroma] per level, for light and dark.
// Light gets more saturated, not darker, so black text always reads.
// Dark stays deep, so white text always reads.
const LIGHT: [number, number][] = [[0.97, 0.01], [0.93, 0.05], [0.88, 0.1], [0.83, 0.15], [0.78, 0.2]];
const DARK: [number, number][] = [[0.2, 0.01], [0.26, 0.04], [0.32, 0.07], [0.39, 0.1], [0.46, 0.13]];
// For small marks (dots, bars, lettering): strong in both schemes.
const INK_LIGHT: [number, number] = [0.64, 0.18];
const INK_DARK: [number, number] = [0.8, 0.16];
const CALM_LIGHT: [number, number, number] = [0.96, 0.02, 230];
const CALM_DARK: [number, number, number] = [0.21, 0.025, 245];

function oklch(l: number, c: number, h: number) {
  return `oklch(${l.toFixed(3)} ${c.toFixed(3)} ${h.toFixed(1)})`;
}

export function pollenColor(id: NaafPollenKey, level: number): string {
  const [ll, lc] = LIGHT[level];
  const [dl, dc] = DARK[level];
  return `light-dark(${oklch(ll, lc, HUE[id])}, ${oklch(dl, dc, HUE[id])})`;
}

export function inkColor(id: NaafPollenKey): string {
  return `light-dark(${oklch(...INK_LIGHT, HUE[id])}, ${oklch(...INK_DARK, HUE[id])})`;
}

/** Weighted average in OKLab, weight = level². Calm blue-grey when nothing flies. */
function mixColor(pollen: SketchPollen[], strong: boolean): string {
  const active = pollen.filter((p) => p.level > 0);
  if (!active.length) return `light-dark(${oklch(...CALM_LIGHT)}, ${oklch(...CALM_DARK)})`;
  const max = Math.max(...active.map((p) => p.level));
  const level = strong ? Math.min(4, max + 1) : max;
  const side = (table: [number, number][]) => {
    let a = 0, b = 0, w = 0;
    for (const p of active) {
      const weight = p.level ** 2;
      const h = (HUE[p.id] * Math.PI) / 180;
      a += Math.cos(h) * weight;
      b += Math.sin(h) * weight;
      w += weight;
    }
    const hue = ((Math.atan2(b / w, a / w) * 180) / Math.PI + 360) % 360;
    const [l, c] = table[level];
    return oklch(l, c, hue);
  };
  return `light-dark(${side(LIGHT)}, ${side(DARK)})`;
}

// ---------------------------------------------------------------------------
// Shell

const BASE = `
  :root {
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    --muted: color-mix(in srgb, CanvasText 62%, transparent);
    --pad: 1.25rem;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100dvh; }
  body { position: relative; overflow-x: hidden; }
  h1, h2, p, ul { margin: 0; }
  ul { padding: 0; list-style: none; }
  a { color: inherit; }
  .screen { position: relative; min-height: 100dvh; display: flex; flex-direction: column; max-width: 32rem; margin: 0 auto; padding: calc(var(--pad) + env(safe-area-inset-top)) var(--pad) calc(var(--pad) + env(safe-area-inset-bottom)); }
  .place { font-size: 0.875rem; color: var(--muted); }
  .grow { flex: 1; }
  .dot { display: inline-block; width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--c); flex: none; }
  .mini { display: grid; grid-template-columns: auto 1fr auto; gap: 0.375rem 0.625rem; align-items: center; font-size: 0.875rem; }
  .mini li { display: contents; }
  .mini .lvl { color: var(--muted); text-align: right; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.375rem 0.875rem; font-size: 0.8125rem; color: var(--muted); }
  .chips li { display: inline-flex; align-items: center; gap: 0.375rem; }
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

  .switcher { position: fixed; z-index: 100; top: calc(0.5rem + env(safe-area-inset-top)); right: 0.5rem; display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; font: 0.75rem/1.2 system-ui, sans-serif; }
  .switcher > * { display: flex; gap: 0.125rem; align-items: center; padding: 0.25rem; border-radius: 999px; background: color-mix(in srgb, Canvas 70%, transparent); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); box-shadow: 0 1px 4px #0002; }
  .switcher a { padding: 0.25rem 0.5rem; border-radius: 999px; text-decoration: none; }
  .switcher a[aria-current] { background: CanvasText; color: Canvas; }
  .switcher .name { padding: 0 0.375rem; font-weight: 600; }
  .switcher details summary { list-style: none; cursor: pointer; padding: 0.25rem 0.5rem; }
  .switcher details[open] { border-radius: 1rem; flex-direction: column; align-items: stretch; }
`;

export interface Variant {
  id: string;
  name: string;
  note: string;
  render: (m: SketchModel) => { css: string; body: RemixNode; bodyStyle?: string };
}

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

export function SketchPage(
  handle: Handle<{ variant: Variant; index: number; model: SketchModel; preset: string | null; clean: boolean }>
) {
  return () => {
    const { variant, index, model, preset, clean } = handle.props;
    const { css, body, bodyStyle } = variant.render(model);
    const q = preset ? `?data=${preset}` : "";
    const prev = VARIANTS[(index - 1 + VARIANTS.length) % VARIANTS.length];
    const next = VARIANTS[(index + 1) % VARIANTS.length];
    return (
      <Doc title={`${index + 1}. ${variant.name} – skisser`} css={css} bodyStyle={bodyStyle}>
        {body}
        {!clean && (
          <nav class="switcher" aria-label="Skisser">
            <div>
              <a href={`/skisser/${prev.id}${q}`} aria-label="Forrige">‹</a>
              <a href={`/skisser${q}`} class="name">
                {index + 1}/{VARIANTS.length} {variant.name}
              </a>
              <a href={`/skisser/${next.id}${q}`} aria-label="Neste">›</a>
            </div>
            <div>
              <a href={`/skisser/${variant.id}`} aria-current={!preset ? "true" : undefined}>Mock</a>
              {Object.keys(PRESETS).map((p) => (
                <a key={p} href={`/skisser/${variant.id}?data=${p}`} aria-current={preset === p ? "true" : undefined}>
                  {p}
                </a>
              ))}
            </div>
          </nav>
        )}
      </Doc>
    );
  };
}

const INDEX_CSS = `
  body { background: light-dark(#f4f3ef, #111); }
  .index { max-width: 80rem; margin: 0 auto; padding: 1.5rem 1rem 3rem; }
  .index h1 { font-size: 1.75rem; }
  .index > p { color: var(--muted); margin: 0.25rem 0 1rem; max-width: 40rem; }
  .presets { display: flex; flex-wrap: wrap; gap: 0.375rem; margin-bottom: 1.5rem; font-size: 0.875rem; }
  .presets a { padding: 0.25rem 0.75rem; border-radius: 999px; background: light-dark(#fff, #222); text-decoration: none; }
  .presets a[aria-current] { background: CanvasText; color: Canvas; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 1.5rem 1rem; }
  .grid a { text-decoration: none; display: block; }
  .frame { position: relative; aspect-ratio: 390 / 844; border-radius: 1.25rem; overflow: hidden; box-shadow: 0 0 0 1px #0001, 0 4px 16px #0002; }
  .frame iframe { position: absolute; top: 0; left: 0; width: 390px; height: 844px; border: 0; transform-origin: 0 0; pointer-events: none; }
  .grid h2 { font-size: 1rem; margin-top: 0.5rem; }
  .grid p { font-size: 0.8125rem; color: var(--muted); }
`;

// Scales each 390×844 iframe down to its card.
const INDEX_SCRIPT = `
  function fit() {
    document.querySelectorAll(".frame").forEach(function (f) {
      f.querySelector("iframe").style.transform = "scale(" + f.clientWidth / 390 + ")";
    });
  }
  fit(); addEventListener("resize", fit);
`;

export function SketchIndex(handle: Handle<{ preset: string | null }>) {
  return () => {
    const { preset } = handle.props;
    const q = preset ? `data=${preset}` : "";
    return (
      <Doc title="Skisser – Pollenvarsel" css={INDEX_CSS}>
        <main class="index">
          <h1>Skisser for forsiden</h1>
          <p>
            {VARIANTS.length} skisser, fra rolig til vill. Hver pollentype har sin farge, styrken følger nivået, og
            sammen blir de bakgrunnen. Velg data under for å se en rolig eller en tung dag.
          </p>
          <nav class="presets">
            <a href="/skisser" aria-current={!preset ? "true" : undefined}>Mock</a>
            {Object.keys(PRESETS).map((p) => (
              <a key={p} href={`/skisser?data=${p}`} aria-current={preset === p ? "true" : undefined}>
                {p}
              </a>
            ))}
          </nav>
          <div class="grid">
            {VARIANTS.map((v, i) => (
              <a key={v.id} href={`/skisser/${v.id}${q ? `?${q}` : ""}`}>
                <div class="frame">
                  <iframe src={`/skisser/${v.id}?ren${q ? `&${q}` : ""}`} loading="lazy" tabIndex={-1} title={v.name} />
                </div>
                <h2>
                  {i + 1}. {v.name}
                </h2>
                <p>{v.note}</p>
              </a>
            ))}
          </div>
        </main>
        <script innerHTML={unsafeHTML(INDEX_SCRIPT)} />
      </Doc>
    );
  };
}

// ---------------------------------------------------------------------------
// Shared bits

function vars(p: SketchPollen) {
  return `--c: ${p.color}; --ink: ${p.ink}`;
}

function Mini(handle: Handle<{ m: SketchModel; ink?: boolean }>) {
  return () => (
    <ul class="mini" aria-label="Pollentyper">
      {handle.props.m.pollen.map((p) => (
        <li key={p.id} style={`--c: ${handle.props.ink === false ? p.color : p.ink}`}>
          <span class="dot" />
          <span>{p.name}</span>
          <span class="lvl">{p.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Chips(handle: Handle<{ m: SketchModel }>) {
  return () => (
    <ul class="chips" aria-label="Pollentyper">
      {handle.props.m.pollen.map((p) => (
        <li key={p.id} style={`--c: ${p.ink}`}>
          <span class="dot" />
          {p.name} {p.level}
        </li>
      ))}
    </ul>
  );
}

function Place(handle: Handle<{ m: SketchModel; class?: string }>) {
  return () => (
    <p class={handle.props.class ?? "place"}>
      {formatDate(handle.props.m.date)} · {handle.props.m.region}
    </p>
  );
}

function active(m: SketchModel) {
  return m.pollen.filter((p) => p.level > 0);
}

function worst(m: SketchModel): SketchPollen | undefined {
  return [...m.pollen].sort((a, b) => b.level - a.level)[0];
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function formatDate(date: string): string {
  const s = new Intl.DateTimeFormat("nb-NO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`)
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------------------
// The variants, plain to wild

export const VARIANTS: Variant[] = [
  {
    id: "rolig",
    name: "Rolig",
    note: "Bakgrunnen er én blandet farge. Ett ord, én setning, en liten liste.",
    render: (m) => ({
      bodyStyle: `background: ${m.mix}`,
      css: `
        .rolig h1 { font-size: 3.25rem; font-weight: 700; letter-spacing: -0.03em; line-height: 1; margin: 30dvh 0 0.75rem; }
        .rolig .desc { font-size: 1.125rem; max-width: 22rem; }
        .rolig .mini { padding-top: 1rem; border-top: 1px solid color-mix(in srgb, CanvasText 12%, transparent); }
      `,
      body: (
        <main class="screen rolig">
          <Place m={m} />
          <h1>{m.severity}</h1>
          <p class="desc">{m.description}</p>
          <div class="grow" />
          <Mini m={m} />
        </main>
      ),
    }),
  },
  {
    id: "hovedskurk",
    name: "Hovedskurk",
    note: "Den verste pollentypen eier skjermen. Resten står smått under.",
    render: (m) => {
      const w = worst(m);
      const top = w && w.level > 0 ? w : undefined;
      return {
        css: `
          .skurk { min-height: 100dvh; display: grid; grid-template-rows: 56dvh 1fr; }
          .skurk .block { background: ${top ? pollenColor(top.id, Math.max(2, top.level)) : m.mix}; display: flex; flex-direction: column; justify-content: space-between; padding: calc(var(--pad) + env(safe-area-inset-top)) var(--pad) var(--pad); }
          .skurk .big { font-size: clamp(4rem, 24vw, 9rem); font-weight: 800; letter-spacing: -0.05em; line-height: 0.85; }
          .skurk .sub { font-size: 1.25rem; font-weight: 600; margin-top: 0.5rem; }
          .skurk .rest { padding: var(--pad); display: flex; flex-direction: column; gap: 1.25rem; }
        `,
        body: (
          <main class="skurk">
            <section class="block">
              <Place m={m} />
              <div>
                <h1 class="big">{top ? top.name : "Ingen"}</h1>
                <p class="sub">{top ? `${top.label} spredning` : "Lufta er ren i dag"}</p>
              </div>
            </section>
            <section class="rest">
              <p>{m.description}</p>
              <Mini m={m} />
            </section>
          </main>
        ),
      };
    },
  },
  {
    id: "vaer",
    name: "Værapp",
    note: "Som en værapp: stort tall for nivået, fargeovergang ovenfra, pollen som kolonner i et kort.",
    render: (m) => ({
      bodyStyle: `background: linear-gradient(to bottom, ${m.mixStrong}, ${m.mix} 70%)`,
      css: `
        .vaer { text-align: center; align-items: center; }
        .vaer .region { font-size: 1.5rem; font-weight: 500; margin-top: 3rem; }
        .vaer .num { font-size: 7rem; font-weight: 200; line-height: 1; letter-spacing: -0.04em; }
        .vaer .num small { font-size: 2rem; color: var(--muted); }
        .vaer .sev { font-size: 1.25rem; font-weight: 600; }
        .vaer .desc { color: var(--muted); max-width: 20rem; margin-top: 0.25rem; }
        .vaer .card { width: 100%; margin-top: auto; padding: 0.875rem; border-radius: 1rem; background: color-mix(in srgb, Canvas 45%, transparent); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); }
        .vaer .card h2 { font-size: 0.75rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: var(--muted); text-align: left; padding-bottom: 0.625rem; margin-bottom: 0.625rem; border-bottom: 1px solid color-mix(in srgb, CanvasText 12%, transparent); }
        .vaer .cols { display: flex; justify-content: space-around; }
        .vaer .cols li { display: flex; flex-direction: column; align-items: center; gap: 0.375rem; font-size: 0.8125rem; }
        .vaer .bar { width: 0.5rem; height: 3.5rem; border-radius: 999px; background: color-mix(in srgb, CanvasText 10%, transparent); display: flex; align-items: flex-end; overflow: hidden; }
        .vaer .bar span { width: 100%; background: var(--ink); border-radius: 999px; }
        .vaer .cols b { font-size: 1rem; }
      `,
      body: (
        <main class="screen vaer">
          <p class="region">{m.region}</p>
          <p class="num">
            {m.max}
            <small>/4</small>
          </p>
          <p class="sev">{m.severity}</p>
          <p class="desc">{m.description}</p>
          <section class="card">
            <h2>Pollen i dag</h2>
            <ul class="cols">
              {m.pollen.map((p) => (
                <li key={p.id} style={vars(p)}>
                  <span class="bar">
                    <span style={`height: ${p.level * 25}%`} />
                  </span>
                  <b>{p.level}</b>
                  {p.name}
                </li>
              ))}
            </ul>
          </section>
        </main>
      ),
    }),
  },
  {
    id: "flagg",
    name: "Flagg",
    note: "Loddrette striper, én per pollen, bredde etter nivå. Teksten ligger i et ark nederst.",
    render: (m) => {
      const a = active(m);
      return {
        css: `
          .flagg-bg { position: fixed; inset: 0; display: flex; background: ${m.mix}; }
          .flagg-bg span { flex: var(--w) 1 0; background: var(--c); }
          .flagg { position: relative; min-height: 100dvh; display: flex; flex-direction: column; justify-content: flex-end; max-width: 32rem; margin: 0 auto; }
          .flagg .sheet { background: Canvas; border-radius: 1.5rem 1.5rem 0 0; padding: 1.5rem var(--pad) calc(var(--pad) + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 0.75rem; }
          .flagg h1 { font-size: 2.25rem; letter-spacing: -0.02em; line-height: 1.05; }
        `,
        body: (
          <>
            <div class="flagg-bg" aria-hidden="true">
              {a.map((p) => (
                <span key={p.id} style={`--c: ${pollenColor(p.id, Math.min(4, p.level + 1))}; --w: ${p.level}`} />
              ))}
            </div>
            <main class="flagg">
              <section class="sheet">
                <Place m={m} />
                <h1>{m.severity}</h1>
                <p>{m.description}</p>
                <Chips m={m} />
              </section>
            </main>
          </>
        ),
      };
    },
  },
  {
    id: "kake",
    name: "Kake",
    note: "En ring der hver pollen tar plass etter nivået. Nivået står i midten.",
    render: (m) => {
      const a = active(m);
      const total = a.reduce((n, p) => n + p.level, 0);
      let at = 0;
      const stops = a
        .map((p) => {
          const from = (at / total) * 360;
          at += p.level;
          const to = (at / total) * 360;
          return `${p.ink} ${from}deg ${to - 1.5}deg, transparent ${to - 1.5}deg ${to}deg`;
        })
        .join(", ");
      // How much of the ring is filled: the day's load.
      const fill = Math.max(0.08, m.load);
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          .kake { align-items: center; text-align: center; }
          .kake .ring { position: relative; width: min(78vw, 20rem); aspect-ratio: 1; margin: 2.5rem 0 1.5rem; border-radius: 50%;
            background: ${total ? `conic-gradient(from -90deg, ${stops})` : "color-mix(in srgb, CanvasText 10%, transparent)"};
            mask: radial-gradient(circle, transparent ${(1 - 0.12 - fill * 0.22) * 70.7}%, #000 calc(${(1 - 0.12 - fill * 0.22) * 70.7}% + 1px)); }
          .kake .track { position: absolute; inset: 0; border-radius: 50%; border: 1px solid color-mix(in srgb, CanvasText 10%, transparent); }
          .kake .center { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); }
          .kake .center b { display: block; font-size: 2rem; letter-spacing: -0.02em; }
          .kake .holder { position: relative; }
          .kake .desc { max-width: 20rem; }
          .kake .mini { width: 100%; margin-top: auto; text-align: left; }
        `,
        body: (
          <main class="screen kake">
            <Place m={m} />
            <div class="holder">
              <div class="ring" aria-hidden="true" />
              <div class="center">
                <b>{m.severity}</b>
                <span class="place">{m.max} av 4</span>
              </div>
            </div>
            <p class="desc">{m.description}</p>
            <Mini m={m} />
          </main>
        ),
      };
    },
  },
  {
    id: "ord",
    name: "Ordet",
    note: "Nivået som et kjempeord fylt med pollenfargene. Ellers stille.",
    render: (m) => {
      const a = active(m);
      const grad = a.length > 1 ? `linear-gradient(160deg, ${a.map((p) => p.ink).join(", ")})` : a[0]?.ink ?? "CanvasText";
      return {
        css: `
          .ord .word { font-size: clamp(3.5rem, 18.5vw, 8rem); font-weight: 900; letter-spacing: -0.06em; line-height: 0.82; margin: 18dvh 0 0 -0.04em; overflow-wrap: anywhere;
            background: ${grad}; -webkit-background-clip: text; background-clip: text; color: transparent; }
          .ord .desc { font-size: 1.25rem; margin-top: 1.25rem; max-width: 22rem; }
        `,
        body: (
          <main class="screen ord">
            <Place m={m} />
            <h1 class="word">{m.severity}</h1>
            <p class="desc">{m.description}</p>
            <div class="grow" />
            <Chips m={m} />
          </main>
        ),
      };
    },
  },
  {
    id: "sediment",
    name: "Sediment",
    note: "Pollen legger seg i lag fra bunnen. Jo verre dag, jo høyere stabel. Lagene er lista.",
    render: (m) => {
      const a = active(m);
      const sum = a.reduce((n, p) => n + p.level, 0);
      const scale = Math.min(1, 66 / Math.max(1, sum * 9));
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          .sediment { position: relative; z-index: 1; }
          .sediment h1 { font-size: 2.75rem; letter-spacing: -0.02em; line-height: 1; margin: 2.5rem 0 0.5rem; }
          .sediment .desc { max-width: 22rem; }
          .layers { position: fixed; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; }
          .layers li { --h: 0; height: calc(var(--h) * 1dvh); min-height: 2.75rem; margin-top: -1.25rem; background: var(--c); border-radius: 50% 50% 0 0 / 1.25rem 1.25rem 0 0; display: flex; align-items: flex-end; justify-content: space-between; padding: 0 var(--pad) 0.5rem; font-size: 0.875rem; box-shadow: 0 -1px 0 color-mix(in srgb, CanvasText 8%, transparent); }
          .layers li:first-child { margin-top: 0; }
          .layers li:last-child { padding-bottom: calc(0.5rem + env(safe-area-inset-bottom)); }
          .layers .zero { position: fixed; bottom: calc(var(--pad) + env(safe-area-inset-bottom)); left: var(--pad); }
        `,
        body: (
          <>
            <main class="screen sediment">
              <Place m={m} />
              <h1>{m.severity}</h1>
              <p class="desc">{m.description}</p>
            </main>
            <ul class="layers" aria-label="Pollentyper">
              {[...a].sort((x, y) => x.level - y.level).map((p) => (
                <li key={p.id} style={`--c: ${pollenColor(p.id, Math.min(4, p.level + 1))}; --h: ${p.level * 9 * scale}`}>
                  <span>{p.name}</span>
                  <span>{p.label}</span>
                </li>
              ))}
              {!a.length && <li class="zero place" style="background:none;box-shadow:none">Ingenting legger seg i dag</li>}
            </ul>
          </>
        ),
      };
    },
  },
  {
    id: "lappeteppe",
    name: "Lappeteppe",
    note: "Et teppe av fliser og blader. Hver pollen får fliser etter nivå, tomme fliser er ren luft.",
    render: (m) => {
      const cols = 6, rows = 11, n = cols * rows;
      const r = rng(m.seed);
      const tiles: (SketchPollen | undefined)[] = Array(n).fill(undefined);
      const a = active(m);
      const counts = a.map((p) => Math.round((n * p.level) / (4 * Math.max(3, m.pollen.length))));
      const order = [...Array(n).keys()].sort(() => r() - 0.5);
      let k = 0;
      a.forEach((p, i) => {
        for (let j = 0; j < counts[i] && k < n; j++) tiles[order[k++]] = p;
      });
      const shapes = ["0", "50%", "0 100%", "100% 0", "50% 50% 0 0", "0 0 50% 50%"];
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          .quilt { position: fixed; inset: 0; display: grid; grid-template-columns: repeat(${cols}, 1fr); grid-template-rows: repeat(${rows}, 1fr); gap: 3px; padding: 3px; }
          .quilt span { background: var(--c, color-mix(in srgb, Canvas 55%, transparent)); border-radius: var(--r); }
          .lapp { position: relative; justify-content: flex-end; }
          .lapp .card { background: Canvas; border-radius: 1.25rem; padding: 1.25rem; display: flex; flex-direction: column; gap: 0.625rem; box-shadow: 0 8px 30px #0003; }
          .lapp h1 { font-size: 2rem; letter-spacing: -0.02em; line-height: 1.1; }
        `,
        body: (
          <>
            <div class="quilt" aria-hidden="true">
              {tiles.map((p, i) => (
                <span key={i} style={`${p ? `--c: ${pollenColor(p.id, Math.min(4, p.level + 1))};` : ""} --r: ${shapes[Math.floor(r() * shapes.length)]}`} />
              ))}
            </div>
            <main class="screen lapp">
              <section class="card">
                <Place m={m} />
                <h1>{m.severity}</h1>
                <p>{m.description}</p>
                <Chips m={m} />
              </section>
            </main>
          </>
        ),
      };
    },
  },
  {
    id: "take",
    name: "Tåke",
    note: "Myke fargeskyer, én per pollen. Størrelse og styrke følger nivået.",
    render: (m) => {
      const spots = [[15, 20], [85, 30], [30, 70], [80, 80], [50, 45], [10, 95]];
      const layers = active(m)
        .map((p, i) => {
          const [x, y] = spots[i % spots.length];
          return `radial-gradient(circle at ${x}% ${y}%, ${pollenColor(p.id, Math.min(4, p.level + 1))} 0, transparent ${30 + p.level * 14}%)`;
        })
        .join(", ");
      return {
        bodyStyle: `background: ${layers ? layers + ", " : ""}${m.mix}; background-attachment: fixed`,
        css: `
          .take h1 { font-size: 3rem; font-weight: 300; letter-spacing: -0.02em; margin: 1rem 0 0.25rem; }
          .take .desc { max-width: 21rem; font-size: 1.0625rem; }
          .take .mini { margin-top: auto; padding: 1rem; border-radius: 1rem; background: color-mix(in srgb, Canvas 55%, transparent); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
        `,
        body: (
          <main class="screen take">
            <Place m={m} />
            <h1>{m.severity}</h1>
            <p class="desc">{m.description}</p>
            <Mini m={m} />
          </main>
        ),
      };
    },
  },
  {
    id: "landskap",
    name: "Landskap",
    note: "Åser i lag, én per pollen, høyde og farge etter nivå. Himmelen blir disig når det er mye.",
    render: (m) => {
      const a = active(m);
      const W = 400, H = 860;
      const hills = a.map((p, i) => {
        const h = 140 + p.level * 70 - i * 18;
        const base = H - h;
        const phase = (i * 97 + m.seed) % 200;
        let d = `M0 ${H} L0 ${base + 30}`;
        for (let x = 0; x <= W; x += 50) {
          const y = base + Math.sin((x + phase) / 70) * 28 + Math.cos((x + phase * 2) / 37) * 10;
          d += ` L${x} ${y.toFixed(1)}`;
        }
        d += ` L${W} ${H} Z`;
        return { p, d };
      });
      const haze = 0.15 + m.load * 0.6;
      return {
        bodyStyle: `background: linear-gradient(to bottom, light-dark(oklch(0.82 0.08 235), oklch(0.18 0.04 260)), color-mix(in oklch, light-dark(oklch(0.95 0.03 220), oklch(0.28 0.04 260)), ${m.mixStrong} ${haze * 100}%) 65%)`,
        css: `
          .land svg { position: fixed; left: 0; bottom: 0; width: 100%; height: 100dvh; }
          .land .sun { position: fixed; top: 34dvh; right: 16vw; width: 5.5rem; aspect-ratio: 1; border-radius: 50%; background: light-dark(oklch(0.97 0.06 95), oklch(0.85 0.03 260)); box-shadow: 0 0 ${2 + m.load * 8}rem ${1 + m.load * 3}rem light-dark(oklch(0.96 0.08 95 / 0.8), oklch(0.85 0.03 260 / 0.25)); filter: blur(${m.load * 3}px); }
          .land main { position: relative; }
          .land h1 { font-size: 2.75rem; letter-spacing: -0.02em; margin-top: 0.75rem; }
          .land .desc { max-width: 18rem; }
          .land .chips { margin-top: auto; color: CanvasText; }
          .land .chips li { padding: 0.25rem 0.625rem; border-radius: 999px; background: color-mix(in srgb, Canvas 75%, transparent); }
        `,
        body: (
          <div class="land">
            <div class="sun" aria-hidden="true" />
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
              {[...hills].reverse().map(({ p, d }, i) => (
                <path key={p.id} d={d} fill={pollenColor(p.id, Math.min(4, p.level + (i % 2)))} />
              ))}
            </svg>
            <main class="screen">
              <Place m={m} />
              <h1>{m.severity}</h1>
              <p class="desc">{m.description}</p>
              <Chips m={m} />
            </main>
          </div>
        ),
      };
    },
  },
  {
    id: "korn",
    name: "Korn",
    note: "Lufta har korn. Ren luft er glatt, en tung dag er grov og tett som gammel film.",
    render: (m) => {
      const freq = (0.5 + m.max * 0.12).toFixed(2);
      const noise = `url("data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${(0.35 + m.max * 0.2).toFixed(2)} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`
      ).replace(/%2523/g, "%23")}")`;
      const a = active(m);
      const bands = a.length
        ? `linear-gradient(170deg, ${a.map((p, i) => `${pollenColor(p.id, Math.min(4, p.level + 1))} ${(i / a.length) * 100}%`).join(", ")})`
        : m.mix;
      return {
        bodyStyle: `background: ${bands}; background-attachment: fixed`,
        css: `
          body::before { content: ""; position: fixed; inset: -50%; background-image: ${noise}; opacity: ${(m.max * 0.11).toFixed(2)}; mix-blend-mode: multiply; pointer-events: none; }
          @media (prefers-color-scheme: dark) { body::before { mix-blend-mode: screen; filter: invert(1); } }
          .korn { position: relative; font-family: ui-serif, Georgia, serif; }
          .korn h1 { font-size: 3.5rem; font-style: italic; font-weight: 400; margin: auto 0 0.5rem; letter-spacing: -0.02em; }
          .korn .desc { font-size: 1.25rem; line-height: 1.35; max-width: 22rem; margin-bottom: 2rem; }
          .korn .mini { font-family: system-ui, sans-serif; }
        `,
        body: (
          <main class="screen korn">
            <Place m={m} />
            <h1>{m.severity}</h1>
            <p class="desc">{m.description}</p>
            <Mini m={m} />
          </main>
        ),
      };
    },
  },
  {
    id: "glass",
    name: "Glass",
    note: "Store fargeformer bak et frostet glass, som en widget. Formene vokser med nivået.",
    render: (m) => {
      const a = active(m);
      const spots = [[-10, 5], [55, 15], [5, 55], [60, 62], [25, 30], [40, 85]];
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          .shapes { position: fixed; inset: 0; overflow: hidden; }
          .shapes span { position: absolute; left: var(--x); top: var(--y); width: var(--s); aspect-ratio: 1; border-radius: var(--r); background: var(--c); transform: rotate(var(--t)); }
          .glass { position: relative; justify-content: center; }
          .glass .pane { border-radius: 1.75rem; padding: 1.5rem; display: flex; flex-direction: column; gap: 1rem; background: color-mix(in srgb, Canvas 38%, transparent); backdrop-filter: blur(28px) saturate(1.6); -webkit-backdrop-filter: blur(28px) saturate(1.6); box-shadow: inset 0 0 0 1px color-mix(in srgb, Canvas 50%, transparent), 0 20px 50px #0002; }
          .glass h1 { font-size: 3rem; letter-spacing: -0.03em; line-height: 1; }
        `,
        body: (
          <>
            <div class="shapes" aria-hidden="true">
              {a.map((p, i) => {
                const [x, y] = spots[i % spots.length];
                return (
                  <span
                    key={p.id}
                    style={`--c: ${pollenColor(p.id, Math.min(4, p.level + 2))}; --x: ${x}%; --y: ${y}%; --s: ${25 + p.level * 13}vmax; --r: ${i % 2 ? "50%" : "38% 62% 55% 45% / 50% 40% 60% 50%"}; --t: ${i * 40}deg`}
                  />
                );
              })}
            </div>
            <main class="screen glass">
              <section class="pane">
                <Place m={m} />
                <h1>{m.severity}</h1>
                <p>{m.description}</p>
                <Mini m={m} />
              </section>
            </main>
          </>
        ),
      };
    },
  },
  {
    id: "lavalampe",
    name: "Lavalampe",
    note: "Fargeklumper som flyter og smelter sammen. Jo mer pollen, jo større og raskere.",
    render: (m) => {
      const a = active(m);
      const r = rng(m.seed);
      const dur = 26 - m.max * 4.5;
      const blobs = a.flatMap((p) =>
        Array.from({ length: 1 + Math.ceil(p.level / 2) }, (_, j) => ({
          key: `${p.id}${j}`,
          c: pollenColor(p.id, Math.min(4, p.level + 2)),
          s: 30 + p.level * 9 + r() * 10,
          x: r() * 80 - 10,
          y: r() * 85 - 5,
          d: dur * (0.7 + r() * 0.6),
          delay: -r() * dur,
          path: Math.floor(r() * 3),
        }))
      );
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          .lava { position: fixed; inset: 0; overflow: hidden; filter: blur(36px) saturate(1.3); }
          .lava span { position: absolute; left: var(--x); top: var(--y); width: var(--s); aspect-ratio: 1; border-radius: 50%; background: var(--c); opacity: 0.9; animation: var(--p) var(--d) ease-in-out var(--delay) infinite alternate; }
          @keyframes p0 { to { transform: translate(30vw, 35dvh) scale(1.2); } }
          @keyframes p1 { to { transform: translate(-25vw, 20dvh) scale(0.8); } }
          @keyframes p2 { to { transform: translate(15vw, -30dvh) scale(1.3); } }
          @media (prefers-reduced-motion: reduce) { .lava span { animation: none; } }
          .lavam { position: relative; }
          .lavam h1 { font-size: clamp(3rem, 17vw, 5rem); font-weight: 800; letter-spacing: -0.04em; line-height: 0.95; margin-top: 22dvh; }
          .lavam .desc { font-size: 1.125rem; margin-top: 0.75rem; max-width: 20rem; }
          .lavam .chips { margin-top: auto; color: CanvasText; }
        `,
        body: (
          <>
            <div class="lava" aria-hidden="true">
              {blobs.map((b) => (
                <span
                  key={b.key}
                  style={`--c: ${b.c}; --s: ${b.s.toFixed(0)}vmax; --x: ${b.x.toFixed(0)}%; --y: ${b.y.toFixed(0)}%; --d: ${b.d.toFixed(1)}s; --delay: ${b.delay.toFixed(1)}s; --p: p${b.path}`}
                />
              ))}
            </div>
            <main class="screen lavam">
              <Place m={m} />
              <h1>{m.severity}</h1>
              <p class="desc">{m.description}</p>
              <Chips m={m} />
            </main>
          </>
        ),
      };
    },
  },
  {
    id: "kvittering",
    name: "Kvittering",
    note: "Dagens pollen som en kvittering på farget bakgrunn. Strekkoden er pollenfargene.",
    render: (m) => {
      const a = active(m);
      const total = a.reduce((n, p) => n + p.level, 0);
      let at = 0;
      const barcode = a.length
        ? `linear-gradient(to right, ${a
            .map((p) => {
              const from = (at / total) * 100;
              at += p.level;
              return `${p.ink} ${from}% ${(at / total) * 100}%`;
            })
            .join(", ")})`
        : "CanvasText";
      return {
        bodyStyle: `background: ${m.mixStrong}`,
        css: `
          .receipt-wrap { min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 2rem 1.25rem; }
          .receipt { width: 100%; max-width: 22rem; background: light-dark(#fffdf6, #1b1b1b); color: CanvasText; font: 0.875rem/1.5 ui-monospace, "SF Mono", Menlo, monospace; padding: 1.5rem 1.25rem 2rem; text-transform: uppercase;
            mask: conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 7px repeat-x, linear-gradient(#000 0 0) top / 100% calc(100% - 7px) no-repeat;
            box-shadow: 0 10px 30px #0003; transform: rotate(-1.2deg); }
          .receipt h1 { font-size: 1.25rem; text-align: center; letter-spacing: 0.1em; }
          .receipt .c { text-align: center; }
          .receipt hr { border: 0; border-top: 1px dashed currentColor; margin: 0.875rem 0; opacity: 0.5; }
          .receipt li { display: flex; gap: 0.5rem; }
          .receipt li .fill { flex: 1; border-bottom: 1px dotted color-mix(in srgb, CanvasText 40%, transparent); margin-bottom: 0.35em; }
          .receipt .sum { font-size: 1.25rem; font-weight: 700; display: flex; justify-content: space-between; }
          .receipt .note { text-transform: none; margin-top: 0.75rem; }
          .receipt .code { height: 3.25rem; margin-top: 1.25rem; background: ${barcode}; mask: repeating-linear-gradient(to right, #000 0 2px, #0000 2px 4px, #000 4px 5px, #0000 5px 8px, #000 8px 11px, #0000 11px 12px); }
        `,
        body: (
          <main class="receipt-wrap">
            <article class="receipt">
              <h1>Pollenvarsel</h1>
              <p class="c">{m.region}</p>
              <p class="c">{m.date}</p>
              <hr />
              <ul aria-label="Pollentyper">
                {m.pollen.map((p) => (
                  <li key={p.id}>
                    <span>{p.name}</span>
                    <span class="fill" />
                    <span>
                      {p.level} {p.label}
                    </span>
                  </li>
                ))}
              </ul>
              <hr />
              <p class="sum">
                <span>Maks</span>
                <span>
                  {m.max}/4 {m.severity}
                </span>
              </p>
              <p class="note">{m.description}</p>
              <div class="code" aria-hidden="true" />
              <p class="c" style="margin-top:0.5rem">Takk for at du sjekket</p>
            </article>
          </main>
        ),
      };
    },
  },
  {
    id: "regn",
    name: "Pollenregn",
    note: "Skrå streker regner over skjermen i pollenfargene. Tettheten og farten følger nivået.",
    render: (m) => {
      const a = active(m);
      const r = rng(m.seed + 3);
      const count = a.length ? Math.round(m.max * 14 + m.load * 50) : 0;
      const streaks = Array.from({ length: count }, (_, i) => {
        // Pick pollen weighted by level.
        const total = a.reduce((n, p) => n + p.level, 0);
        let t = r() * total;
        const p = a.find((q) => (t -= q.level) < 0) ?? a[0];
        return {
          key: i,
          c: inkColor(p.id),
          x: r() * 130 - 15,
          len: 6 + r() * 16 + p.level * 3,
          w: 2 + r() * 3,
          d: (2.6 - m.max * 0.35) * (0.6 + r() * 0.8),
          delay: -r() * 4,
        };
      });
      return {
        bodyStyle: `background: ${m.mix}`,
        css: `
          body { background: color-mix(in oklab, Canvas 55%, ${m.mix}) !important; }
          .rain { position: fixed; inset: 0; overflow: hidden; transform: skewX(-18deg); }
          .rain span { position: absolute; top: -30dvh; left: var(--x); width: var(--w); height: var(--l); border-radius: 999px; background: linear-gradient(to bottom, transparent, var(--c)); animation: fall var(--d) linear var(--delay) infinite; }
          @keyframes fall { to { transform: translateY(160dvh); } }
          @media (prefers-reduced-motion: reduce) { .rain span { animation: none; top: calc(var(--x) * 0.8dvh); } }
          .rainm { position: relative; }
          .rainm h1 { font-size: clamp(3rem, 16vw, 4.75rem); font-weight: 900; letter-spacing: -0.04em; line-height: 0.9; margin-top: auto; text-transform: uppercase; }
          .rainm .desc { font-size: 1.125rem; margin: 0.75rem 0 1.5rem; max-width: 20rem; }
          .rainm .mini { padding: 1rem; border-radius: 1rem; background: color-mix(in srgb, Canvas 80%, transparent); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
        `,
        body: (
          <>
            <div class="rain" aria-hidden="true">
              {streaks.map((s) => (
                <span
                  key={s.key}
                  style={`--c: ${s.c}; --x: ${s.x.toFixed(1)}vw; --l: ${s.len.toFixed(0)}dvh; --w: ${s.w.toFixed(1)}px; --d: ${s.d.toFixed(2)}s; --delay: ${s.delay.toFixed(2)}s`}
                />
              ))}
            </div>
            <main class="screen rainm">
              <Place m={m} />
              <h1>{m.severity}</h1>
              <p class="desc">{m.description}</p>
              <Mini m={m} />
            </main>
          </>
        ),
      };
    },
  },
];
