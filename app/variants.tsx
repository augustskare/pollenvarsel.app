// Design variants of the home screen, for exploring a severity-colored
// layout. Each selected pollen type has its own color, the day's overall
// level drives the background, and the per-pollen values sit in a small list.
//
// Served at /varianter (all side by side) and /varianter/:n (one at a
// time). ?demo=ingen|rolig|moderat|kraftig swaps in example values so each
// variant can be seen on a calm and a bad day. Not linked from the app.

import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { LEVELS, describe, type Day, type NaafPollenKey, type Pollen, type Region } from "./naaf.ts";
import { Icon } from "./icons.tsx";
import { routes } from "./routes.ts";

// ---------------------------------------------------------------------------
// Colors

/** One hue per pollen type, roughly after the plant. */
export const POLLEN_COLOR: Record<NaafPollenKey, string> = {
  hassel: "#b5835a",
  or: "#e4713f",
  salix: "#b9c82e",
  bjork: "#f5b700",
  gress: "#3fb36e",
  burot: "#9a7be0",
};

/** Overall level 0–4: calm mint to alarm pink-red. */
export const SEVERITY_COLOR = ["#bfe6d0", "#dcec8a", "#ffd75e", "#ff9a4a", "#ee4b6a"];

type RGB = [number, number, number];

function hex(color: string): RGB {
  const n = parseInt(color.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

function mix(a: string, b: string, t: number): string {
  const [x, y] = [hex(a), hex(b)];
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}

function alpha(color: string, a: number): string {
  const [r, g, b] = hex(color);
  return `rgb(${r} ${g} ${b} / ${Math.round(a * 100)}%)`;
}

/** Dark or light text, whichever reads on `bg`. */
function ink(bg: string): string {
  const [r, g, b] = hex(bg).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.3 ? "#16161a" : "#ffffff";
}

/** Pollen hues averaged, weighted by level. Gray when nothing is in the air. */
function weightedMix(pollen: ViewPollen[]): string {
  const active = pollen.filter((p) => p.distribution > 0);
  const total = active.reduce((sum, p) => sum + p.distribution, 0);
  if (!total) return "#d8dcd9";
  const rgb = [0, 1, 2].map((i) =>
    active.reduce((sum, p) => sum + hex(p.color)[i] * p.distribution, 0) / total
  ) as RGB;
  return toHex(rgb);
}

// ---------------------------------------------------------------------------
// View model

interface ViewPollen extends Pollen {
  color: string;
}

export interface VariantView {
  n: number;
  regionId: string;
  regionName: string;
  date: string;
  level: number;
  levelName: string;
  description: string;
  /** Selected pollen, most severe first. */
  pollen: ViewPollen[];
  /** Selected pollen with any spread, most severe first. */
  active: ViewPollen[];
  regions: { id: string; name: string }[];
  demo: string | undefined;
  embed: boolean;
}

export const DEMOS: Record<string, Partial<Record<NaafPollenKey, number>>> = {
  ingen: {},
  rolig: { or: 1, salix: 1 },
  moderat: { hassel: 1, or: 1, salix: 2, bjork: 2 },
  kraftig: { or: 1, salix: 3, bjork: 4, gress: 2 },
};

export function buildView({
  n,
  region,
  today,
  selected,
  regions,
  demo,
  embed,
}: {
  n: number;
  region: Region;
  today: Day | undefined;
  selected: NaafPollenKey[];
  regions: { id: string; name: string }[];
  demo: string | undefined;
  embed: boolean;
}): VariantView {
  let pollen: Pollen[] = (today?.pollen ?? []).filter((p) => selected.includes(p.id));
  const preset = demo ? DEMOS[demo] : undefined;
  if (preset) {
    pollen = pollen.map((p) => {
      const distribution = preset[p.id] ?? 0;
      return { ...p, distribution, description: LEVELS[distribution] };
    });
  }
  const view = pollen
    .map((p) => ({ ...p, color: POLLEN_COLOR[p.id] }))
    .sort((a, b) => b.distribution - a.distribution);
  const level = Math.max(0, ...view.map((p) => p.distribution));

  return {
    n,
    regionId: region.id,
    regionName: region.name,
    date: formatDate(today?.date ?? new Date().toISOString().slice(0, 10)),
    level,
    levelName: LEVELS[level],
    description: describe(pollen),
    pollen: view,
    active: view.filter((p) => p.distribution > 0),
    regions,
    demo: preset ? demo : undefined,
    embed,
  };
}

// ---------------------------------------------------------------------------
// Shared pieces

const BASE = `
  :root {
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; }
  .screen { position: relative; flex: 1; display: flex; flex-direction: column; width: 100%; max-width: 40rem; margin: 0 auto; padding: 0 1.25rem; z-index: 1; }
  main { flex: 1; display: flex; flex-direction: column; padding-top: calc(3.5rem + env(safe-area-inset-top)); }
  h1, h2, p, ul, ol, dl { margin: 0; }
  ul, ol { padding: 0; list-style: none; }
  a { color: inherit; }
  .eyebrow { font-size: 0.875rem; font-weight: 500; opacity: 0.75; }
  .spacer { flex: 1; }
  .app-footer { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem 0 calc(1rem + env(safe-area-inset-bottom)); font-size: 0.875rem; }
  .app-footer form { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .select { position: relative; display: inline-flex; align-items: center; }
  .select::after { content: ""; position: absolute; right: 0.125rem; width: 0.375rem; height: 0.375rem; margin-top: -0.25rem; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); pointer-events: none; }
  .select select { appearance: none; field-sizing: content; margin: 0; padding: 0.25rem 1rem 0.25rem 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  .select option { color: CanvasText; background: Canvas; }
  .icon-link { display: inline-flex; padding: 0.25rem; color: inherit; }
  .js .save { display: none; }
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
  .variant-nav { position: fixed; top: calc(0.75rem + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 10; display: flex; align-items: center; gap: 0.25rem; padding: 0.25rem; border-radius: 999px; background: rgb(0 0 0 / 55%); color: #fff; font-size: 0.8125rem; -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  .variant-nav a { display: inline-flex; align-items: center; justify-content: center; min-width: 2rem; height: 2rem; padding: 0 0.5rem; border-radius: 999px; text-decoration: none; }
  .variant-nav a:hover { background: rgb(255 255 255 / 15%); }
  .variant-nav .current { font-variant-numeric: tabular-nums; padding: 0 0.25rem; }
`;

const ENHANCE = `
  document.documentElement.classList.add("js");
  document.addEventListener("change", function (event) {
    var select = event.target;
    if (select instanceof HTMLSelectElement && select.name === "region" && select.form) select.form.submit();
  });
`;

function Footer(handle: Handle<{ v: VariantView }>) {
  return () => {
    const { v } = handle.props;
    return (
      <footer class="app-footer">
        <form method="post" action={routes.saveRegion.href()}>
          <input type="hidden" name="back" value={variantHref(v.n, v.demo, v.embed)} />
          <label for="region" class="visually-hidden">
            Område
          </label>
          <span class="select">
            <select id="region" name="region">
              {v.regions.map((r) => (
                <option key={r.id} value={r.id} selected={r.id === v.regionId}>
                  {r.name}
                </option>
              ))}
            </select>
          </span>
          <button type="submit" class="save">
            Lagre
          </button>
        </form>
        <a href={routes.settings.href()} class="icon-link" target="_top">
          <Icon name="gear" size={20} />
          <span class="visually-hidden">Innstillinger</span>
        </a>
      </footer>
    );
  };
}

function variantHref(n: number, demo?: string, embed?: boolean): string {
  const params = new URLSearchParams();
  if (demo) params.set("demo", demo);
  if (embed) params.set("embed", "1");
  const query = params.toString();
  return `/varianter/${n}${query ? `?${query}` : ""}`;
}

function VariantNav(handle: Handle<{ v: VariantView }>) {
  return () => {
    const { v } = handle.props;
    const prev = ((v.n + VARIANTS.length - 2) % VARIANTS.length) + 1;
    const next = (v.n % VARIANTS.length) + 1;
    return (
      <nav class="variant-nav" aria-label="Varianter">
        <a href="/varianter" aria-label="Alle varianter">
          Alle
        </a>
        <a href={variantHref(prev, v.demo)} aria-label="Forrige variant">
          ‹
        </a>
        <span class="current">
          {v.n} / {VARIANTS.length}
        </span>
        <a href={variantHref(next, v.demo)} aria-label="Neste variant">
          ›
        </a>
      </nav>
    );
  };
}

function Shell(handle: Handle<{ v: VariantView; css: string; children?: RemixNode }>) {
  return () => {
    const { v, css } = handle.props;
    return (
      <html lang="nb">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <meta name="robots" content="noindex" />
          <title>{`Variant ${v.n} – Pollenvarsel`}</title>
          <style innerHTML={unsafeHTML(BASE + css)} />
        </head>
        <body class={`v${v.n} level-${v.level}`}>
          {v.embed ? null : <VariantNav v={v} />}
          {handle.props.children}
          <script innerHTML={unsafeHTML(ENHANCE)} />
        </body>
      </html>
    );
  };
}

function Empty(handle: Handle<{ v: VariantView }>) {
  return () =>
    handle.props.v.pollen.length === 0 ? (
      <p>
        Du har ikke valgt noen pollentyper. <a href={routes.settings.href()}>Velg pollentyper</a>.
      </p>
    ) : null;
}

// ---------------------------------------------------------------------------
// The variants

interface Variant {
  title: string;
  summary: string;
  render: (v: VariantView) => RemixNode;
}

/** Six spots spread over the screen for the color fields. */
const SPOTS = [
  [18, 12],
  [85, 22],
  [30, 55],
  [78, 62],
  [12, 88],
  [70, 95],
];

// Aurora -------------------------------------------------------------------
function Aurora(v: VariantView) {
  const fields = v.pollen
    .map((p, i) => {
      const [x, y] = SPOTS[i % SPOTS.length];
      const size = 35 + p.distribution * 15;
      const a = p.distribution ? 0.25 + p.distribution * 0.17 : 0.08;
      return `radial-gradient(circle at ${x}% ${y}%, ${alpha(p.color, a)}, transparent ${size}%)`;
    })
    .join(", ");
  const css = `
    body { background: ${fields || "none"}, light-dark(#fbfaf7, #0d0f14); background-attachment: fixed; }
    .headline { margin: 0.5rem 0 0.75rem; font-size: clamp(3.5rem, 18vw, 5.5rem); font-weight: 700; letter-spacing: -0.04em; line-height: 0.95; }
    .lede { max-width: 26ch; font-size: 1.0625rem; opacity: 0.8; }
    .chips { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1.5rem; }
    .chip { display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.375rem 0.75rem; border-radius: 999px; font-size: 0.875rem; background: light-dark(rgb(255 255 255 / 65%), rgb(255 255 255 / 10%)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
    .chip i { width: 0.625rem; height: 0.625rem; border-radius: 50%; }
    .chip span { opacity: 0.65; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">{v.levelName}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="chips" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li class="chip" key={p.id}>
                <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.3 }} />
                {p.name} <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Heat ---------------------------------------------------------------------
function Heat(v: VariantView) {
  const bg = SEVERITY_COLOR[v.level];
  const fg = ink(bg);
  const css = `
    :root { color-scheme: ${fg === "#ffffff" ? "dark" : "light"}; }
    body { background: ${bg}; color: ${fg}; }
    .big { display: flex; align-items: baseline; gap: 0.5rem; margin-top: 1rem; }
    .num { font-size: clamp(8rem, 45vw, 12rem); font-weight: 800; line-height: 0.8; letter-spacing: -0.06em; font-variant-numeric: tabular-nums; }
    .of { font-size: 1.5rem; font-weight: 600; opacity: 0.5; }
    .word { margin-top: 0.75rem; font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; }
    .lede { margin-top: 0.5rem; max-width: 30ch; opacity: 0.75; }
    .rows { margin-top: 2rem; border-top: 1.5px solid currentColor; }
    .row { display: flex; align-items: center; justify-content: space-between; padding: 0.625rem 0; border-bottom: 1px solid color-mix(in srgb, currentColor 20%, transparent); font-size: 0.9375rem; }
    .pips { display: flex; gap: 3px; }
    .pips i { width: 1.25rem; height: 0.375rem; border-radius: 2px; background: color-mix(in srgb, currentColor 18%, transparent); }
    .pips i.on { background: currentColor; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <div class="big" aria-hidden="true">
            <span class="num">{v.level}</span>
            <span class="of">/ 4</span>
          </div>
          <h1 class="word">{v.levelName}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="rows" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li class="row" key={p.id}>
                <span>{p.name}</span>
                <span class="pips" title={p.description} aria-label={p.description}>
                  {[1, 2, 3, 4].map((i) => (
                    <i key={i} class={i <= p.distribution ? "on" : undefined} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Bands --------------------------------------------------------------------
function Bands(v: VariantView) {
  const css = `
    body { background: light-dark(#f6f5f1, #111214); }
    .bars { position: fixed; inset: 0; display: flex; z-index: 0; }
    .bar { position: relative; flex: 1; }
    .bar::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: var(--h); background: var(--c); transition: height 0.6s; }
    main { padding-top: calc(4rem + env(safe-area-inset-top)); }
    .headline { font-size: 2.75rem; font-weight: 800; letter-spacing: -0.03em; line-height: 1; margin: 0.25rem 0 0.5rem; }
    .lede { max-width: 28ch; opacity: 0.75; }
    .labels { display: flex; margin: 0 -1.25rem; }
    .labels { background: light-dark(rgb(255 255 255 / 70%), rgb(0 0 0 / 55%)); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); }
    .labels li { flex: 1; padding: 0.625rem 0.25rem 0; text-align: center; font-size: 0.75rem; font-weight: 600; }
    .labels li span { display: block; font-weight: 400; opacity: 0.7; }
    .screen { padding-bottom: 0; }
    .app-footer { margin: 0 -1.25rem; padding-left: 1.25rem; padding-right: 1.25rem; background: light-dark(rgb(255 255 255 / 70%), rgb(0 0 0 / 55%)); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); }
  `;
  const style = v.pollen
    .map(
      (p) =>
        `.bar-${p.id} { --c: ${p.color}; --h: ${p.distribution ? 8 + p.distribution * 11 : 3}%; }`
    )
    .join("\n");
  return (
    <Shell v={v} css={css + style}>
      <div class="bars" aria-hidden="true">
        {v.pollen.map((p) => (
          <div key={p.id} class={`bar bar-${p.id}`} />
        ))}
      </div>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">{v.levelName} i dag</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="labels" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                {p.name}
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Ring ---------------------------------------------------------------------
function Ring(v: VariantView) {
  const n = Math.max(1, v.pollen.length);
  const gap = 2;
  const stops = v.pollen
    .map((p, i) => {
      const from = (i / n) * 360 + gap / 2;
      const to = ((i + 1) / n) * 360 - gap / 2;
      const c = p.distribution ? alpha(p.color, 0.35 + p.distribution * 0.1625) : "rgb(255 255 255 / 8%)";
      return `transparent ${from - gap / 2}deg ${from}deg, ${c} ${from}deg ${to}deg, transparent ${to}deg ${to + gap / 2}deg`;
    })
    .join(", ");
  const glow = SEVERITY_COLOR[v.level];
  const css = `
    :root { color-scheme: dark; }
    body { background: radial-gradient(circle at 50% 38%, ${alpha(glow, 0.18 + v.level * 0.06)}, transparent 60%), #0c0c0f; color: #f4f4f6; }
    main { align-items: center; text-align: center; }
    .ring { position: relative; width: min(78vw, 20rem); aspect-ratio: 1; margin: 1.5rem auto 1.25rem; border-radius: 50%; background: conic-gradient(${stops || "rgb(255 255 255 / 8%) 0deg 360deg"}); -webkit-mask: radial-gradient(circle, transparent 58%, #000 59%); mask: radial-gradient(circle, transparent 58%, #000 59%); }
    .center { position: absolute; top: 0; left: 50%; width: min(78vw, 20rem); aspect-ratio: 1; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; justify-content: center; }
    .stage { position: relative; }
    .center h1 { font-size: 2.25rem; font-weight: 600; letter-spacing: -0.02em; }
    .center p { font-size: 0.8125rem; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.08em; }
    .lede { max-width: 30ch; opacity: 0.7; font-size: 0.9375rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem 1.5rem; width: 100%; margin-top: 1.5rem; text-align: left; font-size: 0.8125rem; }
    .grid li { display: flex; align-items: center; gap: 0.5rem; }
    .grid i { width: 0.5rem; height: 0.5rem; border-radius: 2px; }
    .grid span { margin-left: auto; opacity: 0.55; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="eyebrow">{v.regionName}</p>
          <div class="stage">
            <div class="ring" aria-hidden="true" />
            <div class="center">
              <p>I dag</p>
              <h1>{v.levelName}</h1>
            </div>
          </div>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="grid" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.25 }} />
                {p.name}
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Watercolor ---------------------------------------------------------------
function Watercolor(v: VariantView) {
  const blobs = v.active.length ? v.active : v.pollen.slice(0, 2);
  const css = `
    :root { color-scheme: light; }
    body { background: #f6f1e7; color: #2b2620; overflow-x: hidden; }
    .wash { position: fixed; inset: -10%; z-index: 0; filter: blur(48px) saturate(1.1); }
    .blob { position: absolute; border-radius: 45% 55% 60% 40% / 50% 40% 60% 50%; mix-blend-mode: multiply; }
    .headline { margin: 2.5rem 0 1rem; font-family: "New York", ui-serif, Georgia, "Times New Roman", serif; font-size: clamp(2.75rem, 13vw, 4rem); font-weight: 400; font-style: italic; letter-spacing: -0.02em; line-height: 1.05; }
    .lede { font-family: ui-serif, Georgia, serif; font-size: 1.125rem; max-width: 28ch; opacity: 0.8; }
    .inline { margin-top: 2rem; font-size: 0.875rem; line-height: 1.8; }
    .inline li { display: inline; }
    .inline li + li::before { content: " · "; opacity: 0.4; }
    .inline b { font-variant: small-caps; font-weight: 600; letter-spacing: 0.04em; text-transform: lowercase; }
    .inline span { opacity: 0.6; }
  `;
  const phrase = ["En rolig dag.", "En lett dag.", "En merkbar dag.", "En kraftig dag.", "En ekstrem dag."][v.level];
  return (
    <Shell v={v} css={css}>
      <div class="wash" aria-hidden="true">
        {blobs.map((p, i) => {
          const [x, y] = SPOTS[(i * 2 + 1) % SPOTS.length];
          const size = 40 + p.distribution * 14;
          return (
            <div
              key={p.id}
              class="blob"
              style={{
                left: `${x - size / 2}%`,
                top: `${y - size / 2}%`,
                width: `${size}%`,
                height: `${size * 0.8}%`,
                background: p.color,
                opacity: p.distribution ? 0.25 + p.distribution * 0.12 : 0.12,
              }}
            />
          );
        })}
      </div>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName}, {v.date}
          </p>
          <h1 class="headline">{phrase}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="inline" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <b>{p.name}</b> <span>{p.description.toLowerCase()}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Sky ----------------------------------------------------------------------
function Sky(v: VariantView) {
  const top = v.active[0]?.color ?? "#7fb8d6";
  const second = v.active[1]?.color ?? mix(top, "#ffffff", 0.3);
  const bottom = mix(SEVERITY_COLOR[v.level], "#1a1530", 0.45);
  const css = `
    :root { color-scheme: dark; }
    body { background: linear-gradient(180deg, ${mix(top, "#000000", 0.1)} 0%, ${mix(second, "#000000", 0.15)} 45%, ${bottom} 100%) fixed; color: #fff; text-shadow: 0 1px 12px rgb(0 0 0 / 15%); }
    main { align-items: center; text-align: center; }
    .place { font-size: 1.75rem; font-weight: 500; margin-top: 1rem; }
    .num { font-size: 7rem; font-weight: 200; line-height: 1; margin: 0.25rem 0 0; font-variant-numeric: tabular-nums; }
    .word { font-size: 1.25rem; font-weight: 500; }
    .sub { font-size: 1rem; opacity: 0.85; }
    .card { width: 100%; margin-top: 2rem; padding: 0.75rem; border-radius: 1rem; background: rgb(0 0 0 / 14%); -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); text-align: left; }
    .card-title { padding: 0 0.25rem 0.5rem; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.7; border-bottom: 0.5px solid rgb(255 255 255 / 25%); }
    .scroller { display: flex; gap: 0.25rem; overflow-x: auto; padding-top: 0.75rem; scrollbar-width: none; }
    .scroller li { flex: 1 0 3.75rem; display: flex; flex-direction: column; align-items: center; gap: 0.375rem; font-size: 0.8125rem; }
    .scroller b { font-size: 1.25rem; font-weight: 500; }
    .scroller i { width: 0.5rem; height: 0.5rem; border-radius: 50%; box-shadow: 0 0 0 1.5px rgb(255 255 255 / 70%); }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="place">{v.regionName}</p>
          <p class="num" aria-hidden="true">
            {v.level}
          </p>
          <h1 class="word">{v.levelName}</h1>
          <p class="sub">
            {v.active[0] ? `Mest ${v.active[0].name.toLowerCase()}` : "Ingen pollen i lufta"}
          </p>
          <Empty v={v} />
          <div class="spacer" />
          <div class="card">
            <p class="card-title">{v.description}</p>
            <ul class="scroller" aria-label="Pollentyper">
              {v.pollen.map((p) => (
                <li key={p.id} title={p.description}>
                  <span>{p.name}</span>
                  <i style={{ background: p.color }} />
                  <b>{p.distribution}</b>
                </li>
              ))}
            </ul>
          </div>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Tint ---------------------------------------------------------------------
function Tint(v: VariantView) {
  // Pollen hues blended by weight, washed out on calm days.
  const blend = weightedMix(v.pollen);
  const bg = mix("#f1f1ee", blend, [0.15, 0.45, 0.7, 0.88, 1][v.level]);
  const fg = ink(bg);
  const css = `
    :root { color-scheme: ${fg === "#ffffff" ? "dark" : "light"}; }
    body { background: ${bg}; color: ${fg}; }
    .headline { margin-top: 1.5rem; font-size: clamp(3.75rem, 21vw, 6.5rem); font-weight: 900; letter-spacing: -0.05em; line-height: 0.85; text-transform: lowercase; hyphens: manual; }
    .lede { margin-top: 1.25rem; max-width: 30ch; font-size: 1rem; }
    table { width: 100%; margin-top: 2rem; border-collapse: collapse; font-size: 0.875rem; }
    td { padding: 0.5rem 0; border-top: 1px solid color-mix(in srgb, currentColor 22%, transparent); }
    td:last-child { text-align: right; opacity: 0.7; }
    td i { display: inline-block; width: 0.5rem; height: 0.5rem; margin-right: 0.5rem; border-radius: 50%; outline: 1px solid color-mix(in srgb, currentColor 35%, transparent); }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">
            {v.levelName}
            <br />
            pollen&shy;dag
          </h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <table>
            <caption class="visually-hidden">Pollentyper</caption>
            <tbody>
              {v.pollen.map((p) => (
                <tr key={p.id}>
                  <td>
                    <i style={{ background: p.color }} />
                    {p.name}
                  </td>
                  <td>{p.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// 8 -------------------------------------------------------------------------
const NOISE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

function Poster(v: VariantView) {
  const a = SEVERITY_COLOR[v.level];
  const b = v.active[0]?.color ?? mix(a, "#ffffff", 0.4);
  const c = v.active[1]?.color ?? a;
  const fg = "#111";
  const css = `
    :root { color-scheme: light; }
    body { background: linear-gradient(160deg, ${b} 0%, ${a} 55%, ${c} 100%) fixed; color: ${fg}; }
    body::before { content: ""; position: fixed; inset: 0; background-image: ${NOISE}; opacity: 0.35; mix-blend-mode: multiply; pointer-events: none; }
    .headline { margin-top: 1rem; font-family: "Helvetica Neue", "Arial Narrow", system-ui, sans-serif; font-stretch: condensed; font-size: min(8rem, calc((100vw - 2.5rem) / ${(v.levelName.length * 0.68).toFixed(2)})); font-weight: 900; line-height: 0.82; letter-spacing: -0.045em; text-transform: uppercase; }
    .meta { display: flex; justify-content: space-between; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.04em; border-bottom: 2px solid currentColor; padding-bottom: 0.5rem; }
    .lede { margin-top: 1rem; max-width: 30ch; font-weight: 500; }
    .mono { margin-top: 2rem; font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 0.8125rem; text-transform: uppercase; }
    .mono li { display: flex; gap: 0.5rem; padding: 0.125rem 0; }
    .mono .dots { flex: 1; border-bottom: 1.5px dotted currentColor; transform: translateY(-0.3em); opacity: 0.5; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="meta">
            <span>{v.regionName}</span>
            <span>{v.date}</span>
          </p>
          <h1 class="headline">{v.levelName}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="mono" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <span class="dots" aria-hidden="true" />
                <span>{p.distribution}/4</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Particles ----------------------------------------------------------------
function Particles(v: VariantView) {
  // Deterministic scatter: same day, same picture.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const dots: { x: number; y: number; r: number; c: string; o: number }[] = [];
  for (const p of v.pollen) {
    const count = p.distribution * p.distribution * 6;
    for (let i = 0; i < count; i++) {
      dots.push({ x: rand() * 100, y: rand() * 100, r: 0.6 + rand() * 1.6, c: p.color, o: 0.45 + rand() * 0.5 });
    }
  }
  const css = `
    body { background: light-dark(#fdfdfb, #0e0f0d); }
    .field { position: fixed; inset: 0; width: 100%; height: 100%; z-index: 0; }
    .card { margin-top: 1rem; padding: 1.25rem; border-radius: 1.25rem; background: light-dark(rgb(255 255 255 / 80%), rgb(20 20 20 / 75%)); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); box-shadow: 0 1px 2px rgb(0 0 0 / 6%), 0 8px 24px rgb(0 0 0 / 6%); }
    .headline { display: flex; align-items: center; gap: 0.625rem; font-size: 2rem; font-weight: 700; letter-spacing: -0.02em; margin: 0.25rem 0 0.5rem; }
    .badge { width: 0.875rem; height: 0.875rem; border-radius: 50%; background: ${SEVERITY_COLOR[v.level]}; box-shadow: 0 0 0 4px ${alpha(SEVERITY_COLOR[v.level], 0.3)}; }
    .lede { opacity: 0.75; font-size: 0.9375rem; }
    .legend { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; margin-top: 1.5rem; padding: 0.875rem; border-radius: 1rem; background: light-dark(rgb(255 255 255 / 80%), rgb(20 20 20 / 75%)); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); font-size: 0.75rem; }
    .legend li { display: flex; flex-direction: column; gap: 0.125rem; }
    .legend b { display: flex; align-items: center; gap: 0.375rem; font-size: 0.8125rem; }
    .legend i { width: 0.5rem; height: 0.5rem; border-radius: 50%; }
    .legend span { opacity: 0.6; padding-left: 0.875rem; }
  `;
  return (
    <Shell v={v} css={css}>
      <svg class="field" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        {dots.map((d, i) => (
          <ellipse key={i} cx={d.x} cy={d.y} rx={d.r * 0.5} ry={d.r * 0.23} fill={d.c} opacity={d.o} />
        ))}
      </svg>
      <div class="screen">
        <main>
          <div class="card">
            <p class="eyebrow">
              {v.regionName} · {v.date}
            </p>
            <h1 class="headline">
              <span class="badge" aria-hidden="true" />
              {v.levelName}
            </h1>
            <p class="lede">{v.description}</p>
            <Empty v={v} />
          </div>
          <div class="spacer" />
          <ul class="legend" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <b>
                  <i style={{ background: p.color }} />
                  {p.name}
                </b>
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Tide ---------------------------------------------------------------------
function Tide(v: VariantView) {
  const height = [12, 22, 32, 42, 54][v.level];
  const colors = (v.active.length ? v.active : v.pollen.slice(0, 1)).map((p) => p.color);
  const stops = colors.length > 1 ? colors.join(", ") : `${colors[0] ?? "#7fb8d6"}, ${colors[0] ?? "#7fb8d6"}`;
  const wave = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 40' preserveAspectRatio='none'%3E%3Cpath d='M0 20 Q150 0 300 20 T600 20 T900 20 T1200 20 V40 H0Z' fill='%23000'/%3E%3C/svg%3E")`;
  const css = `
    body { background: light-dark(#f4f6f7, #0f1113); }
    .water { position: fixed; left: 0; right: 0; bottom: 0; height: ${height}%; z-index: 0; background: linear-gradient(90deg, ${stops}); }
    .water::before { content: ""; position: absolute; left: 0; right: 0; bottom: 100%; height: 1.5rem; background: inherit; -webkit-mask: ${wave} 0 0 / 50% 100% repeat-x; mask: ${wave} 0 0 / 50% 100% repeat-x; }
    .water::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent, rgb(0 0 0 / 22%)); }
    .headline { font-size: 3rem; font-weight: 700; letter-spacing: -0.03em; line-height: 1; margin: 0.375rem 0 0.75rem; }
    .lede { max-width: 28ch; opacity: 0.75; }
    .marks { position: fixed; right: 1rem; top: 0; bottom: 0; z-index: 0; display: flex; flex-direction: column-reverse; justify-content: space-evenly; padding: 18vh 0 0; font-size: 0.6875rem; opacity: 0.45; text-align: right; }
    .floating { color: #fff; text-shadow: 0 1px 6px rgb(0 0 0 / 25%); }
    .floating ul { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; font-size: 0.875rem; }
    .floating li span { opacity: 0.8; }
    .app-footer { color: #fff; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="water" aria-hidden="true" />
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">{v.levelName}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <div class="floating">
            <ul aria-label="Pollentyper">
              {v.pollen.map((p) => (
                <li key={p.id}>
                  {p.name} <span>{p.description.toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </div>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Wind ---------------------------------------------------------------------
function Wind(v: VariantView) {
  // Gusts of color: streaks per pollen, pushed around by a noise field and
  // blurred so neighbours bleed into each other. More pollen, more wind.
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const calm = v.active.length === 0;
  const sources = calm ? v.pollen.filter((p) => p.id === "gress" || p.id === "bjork") : v.active;
  const streaks: { x: number; y: number; rx: number; ry: number; c: string; o: number; r: number }[] = [];
  for (const p of sources) {
    const count = calm ? 2 : 2 + p.distribution * 2;
    for (let i = 0; i < count; i++) {
      streaks.push({
        x: rand() * 390,
        y: 80 + rand() * 760,
        rx: 90 + rand() * 110 + p.distribution * 20,
        ry: 22 + rand() * 40,
        c: p.color,
        o: calm ? 0.25 : 0.45 + p.distribution * 0.12,
        r: -18 - rand() * 14,
      });
    }
  }
  const turbulence = 40 + v.level * 35;
  const top = v.active[0];
  const css = `
    body { background: light-dark(linear-gradient(180deg, #eef3f0, #f7f3e8), linear-gradient(180deg, #0d1712, #121510)); overflow-x: hidden; }
    .wind { position: fixed; inset: -6%; width: 112%; height: 112%; z-index: 0; mix-blend-mode: multiply; animation: drift 24s ease-in-out infinite alternate; }
    @media (prefers-color-scheme: dark) { .wind { mix-blend-mode: screen; opacity: 0.85; } }
    @keyframes drift { from { transform: translate3d(-2%, 1%, 0) scale(1); } to { transform: translate3d(2%, -1%, 0) scale(1.04); } }
    @media (prefers-reduced-motion: reduce) { .wind { animation: none; } }
    .headline { margin: 1.25rem 0 0.25rem; font-family: ui-rounded, "SF Pro Rounded", system-ui, sans-serif; font-size: clamp(3rem, 15vw, 4.5rem); font-weight: 600; letter-spacing: -0.03em; line-height: 1; }
    .carry { font-family: ui-rounded, system-ui, sans-serif; font-size: 1.25rem; font-weight: 500; opacity: 0.8; }
    .lede { margin-top: 1rem; max-width: 28ch; font-size: 0.9375rem; opacity: 0.7; }
    .leaves { margin-top: 2rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0.625rem 1.25rem; font-size: 0.875rem; }
    .leaves li { display: flex; align-items: center; gap: 0.5rem; }
    .leaves i { width: 0.875rem; height: 0.875rem; border-radius: 0 70% 0 70%; transform: rotate(-10deg); }
    .leaves span { margin-left: auto; opacity: 0.6; }
  `;
  return (
    <Shell v={v} css={css}>
      <svg class="wind" aria-hidden="true" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="gust" x="-30%" y="-30%" width="160%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.004 0.016" numOctaves="3" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale={turbulence} xChannelSelector="R" yChannelSelector="G" />
            <feGaussianBlur stdDeviation="16" />
          </filter>
        </defs>
        <g filter="url(#gust)">
          {streaks.map((s, i) => (
            <ellipse
              key={i}
              cx={s.x}
              cy={s.y}
              rx={s.rx}
              ry={s.ry}
              fill={s.c}
              opacity={s.o}
              transform={`rotate(${s.r} ${s.x} ${s.y})`}
            />
          ))}
        </g>
      </svg>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">{v.levelName}</h1>
          <p class="carry">{top ? `Vinden bærer mest ${top.name.toLowerCase()}` : "Stille i lufta i dag"}</p>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="leaves" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.3 }} />
                {p.name}
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Plain -------------------------------------------------------------------
function Plain(v: VariantView) {
  const tint = SEVERITY_COLOR[v.level];
  const css = `
    body { background: linear-gradient(180deg, ${alpha(tint, 0.45)}, transparent 22rem), Canvas; }
    h1 { font-size: 1.75rem; font-weight: 700; letter-spacing: -0.01em; margin: 0 0 0.25rem; }
    .level { display: inline-flex; align-items: center; gap: 0.5rem; margin: 0.75rem 0 0.5rem; font-weight: 600; }
    .level i { width: 0.75rem; height: 0.75rem; border-radius: 50%; background: ${tint}; box-shadow: 0 0 0 1px rgb(0 0 0 / 10%); }
    .lede { opacity: 0.8; }
    table { width: 100%; margin-top: 1.5rem; border-collapse: collapse; font-size: 0.9375rem; }
    td { padding: 0.5rem 0; border-bottom: 1px solid color-mix(in srgb, CanvasText 12%, transparent); }
    td:last-child { text-align: right; color: color-mix(in srgb, CanvasText 60%, transparent); }
    td i { display: inline-block; width: 0.5rem; height: 0.5rem; margin-right: 0.625rem; border-radius: 50%; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <h1>Pollenvarsel</h1>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <p class="level">
            <i aria-hidden="true" />
            {v.levelName} i dag
          </p>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <table>
            <caption class="visually-hidden">Pollentyper</caption>
            <tbody>
              {v.pollen.map((p) => (
                <tr key={p.id}>
                  <td>
                    <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.3 }} />
                    {p.name}
                  </td>
                  <td>{p.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Card --------------------------------------------------------------------
function Card(v: VariantView) {
  const colors = v.active.map((p) => p.color);
  const a = colors[0] ?? SEVERITY_COLOR[0];
  const b = colors[1] ?? mix(a, "#ffffff", 0.35);
  const c = colors[2] ?? SEVERITY_COLOR[v.level];
  const css = `
    body { background: light-dark(#f2f2f7, #000); }
    .hero { position: relative; overflow: hidden; margin-top: 0.75rem; padding: 1.25rem; min-height: 15rem; display: flex; flex-direction: column; justify-content: flex-end; border-radius: 1.25rem; color: #fff; background: radial-gradient(circle at 15% 15%, ${a}, transparent 65%), radial-gradient(circle at 90% 30%, ${b}, transparent 60%), radial-gradient(circle at 50% 110%, ${c}, transparent 70%), ${mix(a, "#222222", 0.35)}; box-shadow: 0 8px 24px rgb(0 0 0 / 12%); }
    .hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 30%, rgb(0 0 0 / 35%)); }
    .hero > * { position: relative; z-index: 1; }
    .hero h1 { font-size: 2.5rem; font-weight: 700; letter-spacing: -0.02em; line-height: 1.05; }
    .hero p { font-size: 0.9375rem; opacity: 0.9; }
    .title { font-size: 2.125rem; font-weight: 700; letter-spacing: 0.01em; }
    .group-header { margin: 1.75rem 0 0.375rem; padding: 0 1rem; font-size: 0.8125rem; text-transform: uppercase; letter-spacing: 0.02em; opacity: 0.6; }
    .cells { background: light-dark(#fff, #1c1c1e); border-radius: 10px; overflow: hidden; }
    .cells li { position: relative; display: flex; align-items: center; gap: 0.75rem; min-height: 2.75rem; padding: 0 1rem; }
    .cells li + li::before { content: ""; position: absolute; top: 0; left: 2.75rem; right: 0; border-top: 0.5px solid color-mix(in srgb, CanvasText 15%, transparent); }
    .cells i { width: 0.75rem; height: 0.75rem; border-radius: 50%; }
    .cells span { margin-left: auto; opacity: 0.55; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="title">I dag</p>
          <div class="hero">
            <p>{v.regionName}</p>
            <h1>{v.levelName}</h1>
            <p>{v.description}</p>
          </div>
          <Empty v={v} />
          <p class="group-header">Pollentyper</p>
          <ul class="cells">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.3 }} />
                {p.name}
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Flower ------------------------------------------------------------------
function Flower(v: VariantView) {
  // One petal ring per pollen type, petal length by level, slowly turning.
  const petals = v.pollen.flatMap((p, i) => {
    const len = p.distribution ? 60 + p.distribution * 28 : 34;
    const per = 3;
    return Array.from({ length: per }, (_, k) => ({
      id: `${p.id}-${k}`,
      angle: (360 / (v.pollen.length * per)) * (i + k * v.pollen.length),
      len,
      color: p.color,
      o: p.distribution ? 0.55 + p.distribution * 0.1 : 0.18,
    }));
  });
  const css = `
    body { background: light-dark(radial-gradient(circle at 50% 40%, ${alpha(SEVERITY_COLOR[v.level], 0.35)}, transparent 70%), radial-gradient(circle at 50% 40%, ${alpha(SEVERITY_COLOR[v.level], 0.2)}, transparent 70%)), light-dark(#faf8f2, #101310); }
    main { align-items: center; text-align: center; }
    .flower { width: min(84vw, 22rem); aspect-ratio: 1; margin: 0.5rem auto 0; animation: turn 90s linear infinite; }
    .flower ellipse { mix-blend-mode: multiply; }
    @media (prefers-color-scheme: dark) { .flower ellipse { mix-blend-mode: screen; } }
    @keyframes turn { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .flower { animation: none; } }
    .headline { margin-top: -0.5rem; font-family: ui-rounded, system-ui, sans-serif; font-size: 2.5rem; font-weight: 700; letter-spacing: -0.02em; }
    .lede { max-width: 30ch; opacity: 0.7; font-size: 0.9375rem; margin-top: 0.25rem; }
    .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.375rem 1rem; margin-top: 1.5rem; font-size: 0.8125rem; }
    .row li { display: flex; align-items: center; gap: 0.375rem; }
    .row i { width: 0.5rem; height: 0.875rem; border-radius: 50%; }
    .row span { opacity: 0.55; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <svg class="flower" viewBox="-200 -200 400 400" aria-hidden="true">
            {petals.map((p) => (
              <ellipse
                key={p.id}
                cx="0"
                cy={-p.len / 2 - 14}
                rx={p.len * 0.22}
                ry={p.len / 2}
                fill={p.color}
                opacity={p.o}
                transform={`rotate(${p.angle})`}
              />
            ))}
            <circle r="18" fill={SEVERITY_COLOR[v.level]} />
          </svg>
          <h1 class="headline">{v.levelName}</h1>
          <p class="lede">{v.description}</p>
          <Empty v={v} />
          <div class="spacer" />
          <ul class="row" aria-label="Pollentyper">
            {v.pollen.map((p) => (
              <li key={p.id}>
                <i style={{ background: p.color, opacity: p.distribution ? 1 : 0.3 }} />
                {p.name} <span>{p.distribution}</span>
              </li>
            ))}
          </ul>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Stacked -----------------------------------------------------------------
function Stacked(v: VariantView) {
  // The level word, over and over, each line in a pollen color, sized by how
  // much of that pollen is in the air.
  const lines = (v.active.length ? v.active : v.pollen.slice(0, 3)).flatMap((p) =>
    Array.from({ length: Math.max(1, p.distribution) }, (_, k) => ({ key: `${p.id}${k}`, p }))
  );
  const word = v.levelName.toUpperCase();
  const css = `
    :root { color-scheme: dark; }
    body { background: #0a0a0a; color: #fff; overflow-x: hidden; }
    .stack { position: fixed; inset: 0; z-index: 0; display: flex; flex-direction: column; justify-content: center; overflow: hidden; transform: rotate(-8deg) scale(1.25); }
    .stack p { margin: -0.12em 0; white-space: nowrap; font-size: calc(100vw / ${(word.length * 0.62).toFixed(2)}); font-weight: 900; letter-spacing: -0.05em; line-height: 1; mix-blend-mode: screen; }
    .stack p:nth-child(even) { transform: translateX(-12%); }
    main { justify-content: flex-end; }
    .panel { padding: 1rem; border-radius: 1rem; background: rgb(0 0 0 / 72%); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
    .panel h1 { font-size: 1.25rem; font-weight: 700; }
    .panel .lede { font-size: 0.875rem; opacity: 0.75; margin: 0.25rem 0 0.75rem; }
    .panel ul { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem; font-size: 0.75rem; }
    .panel b { display: block; font-size: 1.125rem; }
    .app-footer { margin: 0.75rem -1.25rem 0; padding-left: 1.25rem; padding-right: 1.25rem; background: #0a0a0a; }
  `;
  return (
    <Shell v={v} css={css}>
      <div class="stack" aria-hidden="true">
        {lines.map(({ key, p }) => (
          <p key={key} style={{ color: p.color, opacity: p.distribution ? 1 : 0.25 }}>
            {word} {word}
          </p>
        ))}
      </div>
      <div class="screen">
        <main>
          <div class="panel">
            <p class="eyebrow">
              {v.regionName} · {v.date}
            </p>
            <h1>{v.levelName} i dag</h1>
            <p class="lede">{v.description}</p>
            <Empty v={v} />
            <ul aria-label="Pollentyper">
              {v.pollen.map((p) => (
                <li key={p.id} style={{ color: p.distribution ? p.color : undefined }}>
                  <b>{p.distribution}</b>
                  {p.name}
                </li>
              ))}
            </ul>
          </div>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

// Storm -------------------------------------------------------------------
function Storm(v: VariantView) {
  // Saturated blobs racing around; speed and color shift grow with level.
  const colors = v.active.length ? v.active.map((p) => p.color) : ["#7fd1b9", "#b5e3ff"];
  const blobs = [...colors, ...colors, SEVERITY_COLOR[v.level]];
  const speed = [40, 26, 16, 10, 6][v.level];
  const split = v.level * 2;
  const css = `
    :root { color-scheme: dark; }
    body { background: #120818; color: #fff; overflow: hidden; }
    .storm { position: fixed; inset: -25%; z-index: 0; filter: blur(40px) saturate(${1 + v.level * 0.2}); animation: hue ${speed * 2}s linear infinite; }
    .storm i { position: absolute; width: 55%; height: 45%; border-radius: 50%; opacity: 0.9; animation: orbit ${speed}s ease-in-out infinite alternate; }
    @keyframes orbit { 0% { transform: translate(0, 0) scale(1); } 50% { transform: translate(30%, -20%) scale(1.3); } 100% { transform: translate(-25%, 25%) scale(0.9); } }
    @keyframes hue { to { filter: blur(40px) saturate(${1 + v.level * 0.2}) hue-rotate(${v.level * 25}deg); } }
    @media (prefers-reduced-motion: reduce) { .storm, .storm i { animation: none; } }
    .headline { margin-top: 2.5rem; font-size: min(9rem, calc((100vw - 2.5rem) / ${((v.levelName.length + 1) * 0.66).toFixed(2)})); font-weight: 900; font-style: italic; letter-spacing: -0.06em; line-height: 0.8; text-transform: uppercase; transform: rotate(-6deg); transform-origin: left; color: #111; text-shadow: ${split + 2}px 0 rgb(255 0 90 / 85%), -${split + 2}px 0 rgb(0 200 255 / 85%); }
    .eyebrow, .lede span, .app-footer { width: fit-content; padding: 0.125rem 0.375rem; background: #111; color: #fff; opacity: 1; }
    .lede { margin-top: 2.5rem; max-width: 28ch; font-weight: 700; font-size: 1.0625rem; line-height: 1.6; }
    .lede span { -webkit-box-decoration-break: clone; box-decoration-break: clone; }
    .app-footer { width: auto; margin: 0.75rem -1.25rem 0; padding: 0.75rem 1.25rem calc(0.75rem + env(safe-area-inset-bottom)); }
    .tape { margin: 1.5rem -1.25rem 0; padding: 0.5rem 0; overflow: hidden; white-space: nowrap; background: #fff; color: #000; font-weight: 800; font-size: 0.875rem; text-transform: uppercase; transform: rotate(2deg); }
    .tape ul { display: inline-flex; gap: 1.5rem; padding-left: 1.25rem; animation: ticker ${speed * 1.5}s linear infinite; }
    .tape li { display: inline-flex; align-items: center; gap: 0.375rem; }
    .tape i { width: 0.75rem; height: 0.75rem; border-radius: 50%; }
    @keyframes ticker { to { transform: translateX(-50%); } }
    @media (prefers-reduced-motion: reduce) { .tape ul { animation: none; } }
  `;
  const items = [...v.pollen, ...v.pollen];
  return (
    <Shell v={v} css={css}>
      <div class="storm" aria-hidden="true">
        {blobs.map((c, i) => (
          <i
            key={i}
            style={{
              background: c,
              left: `${(i * 37) % 60}%`,
              top: `${(i * 53) % 65}%`,
              animationDelay: `${-i * 3}s`,
              animationDuration: `${speed + i * 2}s`,
            }}
          />
        ))}
      </div>
      <div class="screen">
        <main>
          <p class="eyebrow">
            {v.regionName} · {v.date}
          </p>
          <h1 class="headline">{v.levelName}!</h1>
          <p class="lede">
            <span>{v.description}</span>
          </p>
          <Empty v={v} />
          <div class="spacer" />
          <div class="tape">
            <ul aria-label="Pollentyper">
              {items.map((p, i) => (
                <li key={i} aria-hidden={i >= v.pollen.length ? "true" : undefined}>
                  <i style={{ background: p.color }} />
                  {p.name} {p.distribution}/4
                </li>
              ))}
            </ul>
          </div>
        </main>
        <Footer v={v} />
      </div>
    </Shell>
  );
}

/** Ordered from safe and plain to wild. */
export const VARIANTS: Variant[] = [
  { title: "Enkel", summary: "Safest step from today: same layout, a soft severity tint at the top and a colored dot per pollen in the table.", render: Plain },
  { title: "Kort", summary: "iOS-style: one big summary card painted with the active pollen colors, grouped list below like Settings.", render: Card },
  { title: "Varmeskala", summary: "Whole screen is one severity color (mint to red). Giant 0–4 numeral, rows with 4-step pips.", render: Heat },
  { title: "Blandet farge", summary: "One flat color: pollen hues mixed by weight, washed out on calm days. Heavy lowercase headline, plain table.", render: Tint },
  { title: "Søyler", summary: "Full-height columns per pollen fill from the bottom like an equalizer. Column labels double as the list.", render: Bands },
  { title: "Nordlys", summary: "Soft radial glows, one per pollen, sized by level. Huge level word, glass chips at the bottom. Follows light/dark.", render: Aurora },
  { title: "Himmel", summary: "Weather-app sky: gradient from the worst pollen's color down to a severity dusk. Thin big numeral, frosted forecast card.", render: Sky },
  { title: "Partikler", summary: "Calm canvas sprinkled with colored pollen grains; density grows with level. Floating card and legend grid.", render: Particles },
  { title: "Tidevann", summary: "Colored water rises with the day's level; stripes of the active pollen colors, wave edge, list sits in the water.", render: Tide },
  { title: "Ring", summary: "Dark. A segmented ring, one arc per pollen, brightness by level, with a severity glow behind. Two-column legend.", render: Ring },
  { title: "Akvarell", summary: "Paper background with blurred, multiplied color washes. Serif italic sentence headline, inline small-caps list.", render: Watercolor },
  { title: "Vind", summary: "Nature take: wind-blown streaks of each pollen's color, warped by a noise field and blurred so they splash together. Gustier on bad days, drifts slowly.", render: Wind },
  { title: "Blomst", summary: "Nature: a generative flower, three petals per pollen, petal length by level, turning slowly. Severity color at the core.", render: Flower },
  { title: "Plakat", summary: "Grainy poster gradient (top pollen to severity color). Condensed all-caps headline, monospace dotted leaders.", render: Poster },
  { title: "Stablet", summary: "Wild: the level word repeated and tilted across the screen, one line per level step in each pollen color. Facts in a dark panel.", render: Stacked },
  { title: "Pollenstorm", summary: "Wildest: saturated blobs racing around, faster and more hue-shifting the worse the day. Glitchy italic headline, ticker tape list.", render: Storm },
];

// ---------------------------------------------------------------------------
// Overview: all variants in phone-sized frames

const DEMO_LABELS: [string | undefined, string][] = [
  [undefined, "Ekte data"],
  ["ingen", "Ingen"],
  ["rolig", "Rolig"],
  ["moderat", "Moderat"],
  ["kraftig", "Kraftig"],
];

export function VariantsIndex(handle: Handle<{ demo: string | undefined }>) {
  const css = `
    :root { color-scheme: light dark; font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
    body { margin: 0; padding: 1.5rem; background: light-dark(#f2f2f7, #000); }
    header { max-width: 80rem; margin: 0 auto 1.5rem; }
    h1 { font-size: 2rem; margin: 0 0 0.25rem; }
    header p { margin: 0 0 1rem; opacity: 0.7; }
    .demos { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .demos a { padding: 0.375rem 0.875rem; border-radius: 999px; background: light-dark(#fff, #1c1c1e); color: inherit; text-decoration: none; font-size: 0.875rem; }
    .demos a[aria-current] { background: CanvasText; color: Canvas; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: 2rem 1.5rem; max-width: 80rem; margin: 0 auto; }
    figure { margin: 0; }
    .phone { position: relative; width: 100%; aspect-ratio: 390 / 844; border-radius: 1.75rem; overflow: hidden; background: #000; box-shadow: 0 0 0 1px rgb(0 0 0 / 8%), 0 10px 30px rgb(0 0 0 / 12%); }
    .phone iframe { position: absolute; top: 0; left: 0; width: 390px; height: 844px; border: 0; transform-origin: 0 0; }
    figcaption { margin-top: 0.75rem; font-size: 0.875rem; line-height: 1.4; }
    figcaption a { font-weight: 600; color: inherit; }
    figcaption span { display: block; opacity: 0.65; }
  `;
  // Scale the 390×844 iframes to the width of their frame.
  const fit = `
    function fit() {
      document.querySelectorAll(".phone").forEach(function (phone) {
        phone.firstElementChild.style.transform = "scale(" + phone.clientWidth / 390 + ")";
      });
    }
    fit();
    addEventListener("resize", fit);
  `;
  return () => {
    const { demo } = handle.props;
    return (
      <html lang="nb">
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>Varianter – Pollenvarsel</title>
          <style innerHTML={unsafeHTML(css)} />
        </head>
        <body>
          <header>
            <h1>{VARIANTS.length} varianter</h1>
            <p>Each pollen type has its own color, and the day's overall level drives the background. They go from safe and plain (1) to wild (last). Tap a name to open one full screen. Switch the example data below to see a calm or a bad day.</p>
            <nav class="demos" aria-label="Eksempeldata">
              {DEMO_LABELS.map(([key, label]) => (
                <a key={label} href={key ? `/varianter?demo=${key}` : "/varianter"} aria-current={key === demo ? "page" : undefined}>
                  {label}
                </a>
              ))}
            </nav>
          </header>
          <div class="grid">
            {VARIANTS.map((variant, i) => (
              <figure key={variant.title}>
                <div class="phone">
                  <iframe src={variantHref(i + 1, demo, true)} title={`Variant ${i + 1}`} loading="lazy" />
                </div>
                <figcaption>
                  <a href={variantHref(i + 1, demo)}>
                    {i + 1}. {variant.title}
                  </a>
                  <span>{variant.summary}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <script innerHTML={unsafeHTML(fit)} />
        </body>
      </html>
    );
  };
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("nb-NO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
