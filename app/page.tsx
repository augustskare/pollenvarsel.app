import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { LEVELS, NOT_AVAILABLE, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { colorProperties, hex, lightDark } from "./colors.ts";
import { LEVEL_HUES, levelOf, ringSegments, titleFor, washFor } from "./look.ts";
import { Icon } from "./icons.tsx";
import { routes } from "./routes.ts";

const STYLE = `
  :root {
    ${colorProperties()}
    --pad: 1.25rem;
    --radius: 10px;
    /* Text takes the day's hue (Radix step 12 and 11); plain pages stay sand. */
    --tint-ring: var(--sand-9);
    --tint-11: var(--sand-11);
    --tint-12: var(--sand-12);
    --muted: var(--sand-11);
    --separator: var(--sand-a-6);
    --paper: ${lightDark("sand", 2, 1)};
    --page: ${lightDark("sand", 4, 2)};
    --grouped-bg: ${lightDark("sand", 3, 1)};
    --cell-bg: ${lightDark("sand", 1, 3)};
    --accent: var(--grass-9);
    --glass: light-dark(rgb(255 255 255 / 55%), rgb(255 255 255 / 8%));
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    accent-color: var(--accent);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  a { color: inherit; }
  ${LEVEL_HUES.map(([hue], level) => `.level-${level} { --paper: var(--${hue}-2); --edge-top: ${lightDark(hue, 7, 6)}; --tint-ring: var(--${hue}-11); --tint-11: var(--${hue}-11); --tint-12: var(--${hue}-12); }`).join("\n  ")}
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
  .js .save { display: none; }

  /* The app lives in one frame. On a phone it is the whole screen. On a
     bigger screen it is a phone-sized card in the middle, and behind it the
     same painting, blown up and blurred to fill the screen, the way a music
     player fills the screen with its cover art. */
  body { min-height: 100vh; min-height: 100dvh; background: var(--paper); color: var(--tint-12); }

  /* Safari on iPhone paints the status bar and the strip under the address
     bar flat, in the body's background color; it can't show the painting or
     a gradient there. So the paint fades into that one color at both edges,
     and the bars read as part of the picture. */
  body.home { background: var(--edge-top); }
  .app::before, .app::after { content: ""; position: absolute; left: 0; right: 0; z-index: -1; pointer-events: none; }
  .home .app::before { top: 0; height: calc(env(safe-area-inset-top) + 4rem); background: linear-gradient(var(--edge-top), transparent); }
  .home .app::after { bottom: 0; height: calc(env(safe-area-inset-bottom) + 16rem); background: linear-gradient(transparent, color-mix(in srgb, var(--edge-top) 20%, transparent) 30%, color-mix(in srgb, var(--edge-top) 60%, transparent) 60%, color-mix(in srgb, var(--edge-top) 90%, transparent) 85%, var(--edge-top)); }
  .app { position: relative; isolation: isolate; container-type: inline-size; display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; padding: 0 max(var(--pad), env(safe-area-inset-right)) 0 max(var(--pad), env(safe-area-inset-left)); background: var(--paper); overflow: hidden; }
  .backdrop { display: none; }
  @media (min-width: 36rem) and (min-height: 40rem) {
    body { display: grid; place-items: center; height: 100dvh; padding: 2rem; background: var(--page); overflow: hidden; }
    .app { width: 25.5rem; height: min(55rem, 100%); min-height: 0; border-radius: 2.75rem; overflow-y: auto; scrollbar-width: none; box-shadow: 0 0 0 0.5px light-dark(rgb(0 0 0 / 8%), rgb(255 255 255 / 12%)), 0 2px 6px rgb(0 0 0 / 6%), 0 32px 64px -24px light-dark(rgb(60 40 10 / 35%), rgb(0 0 0 / 70%)); }
    /* The same blobs, stretched from the frame's shape to the window's: each
       blob is as tall, relative to the window, as it is in the frame. */
    body.home { background: var(--paper); }
    .home .app::before, .home .app::after { display: none; }
    .backdrop { display: block; position: fixed; inset: 0; z-index: -1; overflow: hidden; background: var(--paper); }
    .backdrop .wash { inset: -8%; filter: blur(110px); }
    .backdrop .blob { aspect-ratio: auto; height: calc(var(--size) * 0.4636%); }
    .backdrop::after { content: ""; position: absolute; inset: 0; background: light-dark(rgb(255 255 255 / 22%), rgb(0 0 0 / 38%)); }
  }

  /* Watercolor: soft blobs in the day's level colors, multiplied onto paper. */
  .wash { position: absolute; inset: 0; z-index: -2; filter: blur(40px); pointer-events: none; }
  .blob { position: absolute; width: calc(var(--size) * 1%); aspect-ratio: 1; border-radius: 45% 55% 60% 40% / 50% 40% 60% 50%; mix-blend-mode: multiply; }
  @media (prefers-color-scheme: dark) { .wash { opacity: 0.6; } .blob { mix-blend-mode: screen; } }

  main { flex: 1; display: flex; flex-direction: column; padding-top: calc(4.5rem + env(safe-area-inset-top)); }
  main > p { margin: 1rem 0 0; }
  .title { margin: 0; max-width: 14ch; font-family: ui-serif, "New York", Georgia, "Times New Roman", serif; font-size: clamp(2.5rem, 12.5cqi, 3.5rem); font-weight: 600; letter-spacing: -0.02em; line-height: 1.02; text-wrap: balance; }

  /* Each pollen type: a ring in four parts, one per level step. */
  .rings { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.375rem; margin: auto 0 0; padding: 2rem 0 0; list-style: none; }
  .ring { display: flex; align-items: center; gap: 0.375rem; padding: 0.3125rem 0.625rem 0.3125rem 0.4375rem; border-radius: 999px; background: var(--glass); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); font-size: 0.8125rem; line-height: 1; }
  .ring svg { flex: none; width: 1rem; height: 1rem; overflow: visible; }
  .ring path { fill: none; stroke-width: 5.5; stroke-linecap: round; }
  .ring .off { stroke: var(--sand-a-6); }

  /* Footer: where you are and the way to settings. */
  .app-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem 0 calc(var(--pad) + env(safe-area-inset-bottom)); font-size: 0.8125rem; color: var(--tint-11); }
  .app-footer form { display: flex; align-items: center; gap: 0.5rem; margin: 0; min-width: 0; }
  .place { position: relative; display: inline-flex; align-items: center; gap: 0.25rem; min-width: 0; padding: 0.25rem 0; cursor: pointer; }
  .place:hover, .round-button:hover { color: var(--tint-12); }
  .place svg { flex: none; }
  .place select { appearance: none; field-sizing: content; min-width: 0; max-width: 16rem; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-overflow: ellipsis; cursor: pointer; }
  .place select:focus { outline: none; }
  .place:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
  .place option { color: CanvasText; background: Canvas; }
  .app-footer .save { font: inherit; }
  .round-button { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 2rem; height: 2rem; margin-right: -0.375rem; border-radius: 50%; color: inherit; }
  .round-button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

  /* A phone on its side: little height, so less air above the title and the
     pollen in one row. The paint still fills the whole screen, cut-outs too. */
  @media (orientation: landscape) and (max-height: 32rem) {
    main { padding-top: calc(1.75rem + env(safe-area-inset-top)); }
    .title { max-width: 20ch; font-size: clamp(2rem, 11vh, 3rem); }
    .rings { grid-template-columns: repeat(6, minmax(0, 1fr)); padding-top: 1.25rem; }
    .app-footer { padding-top: 0.75rem; padding-bottom: max(0.75rem, env(safe-area-inset-bottom)); }
  }

  /* Settings: grouped list, loosely after iOS Settings, in the day's color:
     the same color as the top of the home screen, so going back and forth
     is a soft cross-fade, and frosted cells like the pollen chips. */
  .grouped { --grouped-bg: var(--edge-top); --cell-bg: var(--glass); --muted: color-mix(in srgb, var(--tint-12) 68%, transparent); --separator: color-mix(in srgb, var(--tint-12) 14%, transparent); --accent: var(--tint-11); }
  .grouped .app { background: var(--grouped-bg); }
  body.grouped { background: var(--grouped-bg); }
  .grouped .cells, .grouped .button, .grouped .round-button { -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
  .grouped main { padding-top: 0; }
  .nav-bar { display: flex; align-items: center; min-height: 2.75rem; padding-top: calc(0.75rem + env(safe-area-inset-top)); }
  .grouped .round-button { width: 2.25rem; height: 2.25rem; margin: 0; background: var(--cell-bg); }
  .large-title { font-size: 2.125rem; font-weight: 700; letter-spacing: 0.01em; margin: 0.25rem 0 1.25rem; }
  .group { margin: 0 0 2rem; padding: 0; border: 0; min-width: 0; }
  .group-header { padding: 0 1rem 0.375rem; font-size: 0.8125rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.02em; }
  .group-footer { margin: 0; padding: 0.375rem 1rem 0; font-size: 0.8125rem; color: var(--muted); }
  .group-footer a { color: inherit; }
  .cells { margin: 0; padding: 0; list-style: none; background: var(--cell-bg); border-radius: var(--radius); overflow: hidden; }
  .cell { position: relative; }
  .cell + .cell::before { content: ""; position: absolute; top: 0; left: 1rem; right: 0; border-top: 0.5px solid var(--separator); }
  .cell label { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 2.75rem; padding: 0.375rem 1rem; cursor: pointer; }
  .cell input { flex: none; margin: 0; }
  /* Safari 17.4+ draws a native switch. Elsewhere, draw one from the checkbox. */
  @supports not selector(::thumb) {
    .cell input[switch] { appearance: none; position: relative; width: 3.1875rem; height: 1.9375rem; border-radius: 1rem; background: color-mix(in srgb, var(--tint-12) 16%, transparent); transition: background-color 0.2s; cursor: pointer; }
    .cell input[switch]::before { content: ""; position: absolute; top: 2px; left: 2px; width: 1.6875rem; height: 1.6875rem; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px #0003; transition: transform 0.2s; }
    .cell input[switch]:checked { background: var(--accent); }
    .cell input[switch]:checked::before { transform: translateX(1.25rem); }
    .cell input[switch]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  }
  .button.destructive { color: var(--red-11); }
  .button { display: block; width: 100%; padding: 0.6875rem 1rem; border: 0; border-radius: var(--radius); background: var(--cell-bg); color: var(--accent); font: inherit; text-align: center; cursor: pointer; }
  /* Cross-fade between pages with the browser's own view transitions. */
  @view-transition { navigation: auto; }
  @media (prefers-reduced-motion: reduce) {
    @view-transition { navigation: none; }
  }
`;

// Marks the page as having JavaScript, so the region picker can save on change
// and its save button is hidden. Without JavaScript the button stays.
const ENHANCE_HEAD = `document.documentElement.classList.add("js");`;
const ENHANCE_REGION = `
  var hint = document.getElementById("region-hint");
  if (hint) hint.textContent = "Varselet oppdateres når du velger et område.";
  document.addEventListener("change", function (event) {
    var select = event.target;
    if (select instanceof HTMLSelectElement && select.name === "region" && select.form) select.form.submit();
  });
`;

function Document(
  handle: Handle<{
    title: string;
    bodyClass?: string;
    /** Status bar color in light and dark, for browsers that still read theme-color. */
    themeColor?: [light: string, dark: string];
    backdrop?: RemixNode;
    children?: RemixNode;
  }>
) {
  return () => (
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{handle.props.title}</title>
        <meta name="description" content="Daglig pollenvarsel for hele Norge" />
        {handle.props.themeColor && (
          <>
            <meta name="theme-color" media="(prefers-color-scheme: light)" content={handle.props.themeColor[0]} />
            <meta name="theme-color" media="(prefers-color-scheme: dark)" content={handle.props.themeColor[1]} />
          </>
        )}
        <script innerHTML={unsafeHTML(ENHANCE_HEAD)} />
        <style innerHTML={unsafeHTML(STYLE)} />
      </head>
      <body class={handle.props.bodyClass}>
        {handle.props.backdrop}
        <div class="app">{handle.props.children}</div>
      </body>
    </html>
  );
}

export function ForecastPage(
  handle: Handle<{
    region: Region;
    today: Day | undefined;
    regions: { id: string; name: string }[];
    noPollenChosen: boolean;
  }>
) {
  return () => {
    const { region, today, regions, noPollenChosen } = handle.props;
    const pollen = today?.pollen ?? [];
    const level = levelOf(pollen);
    const wash = <Wash level={today && !noPollenChosen ? level : 0} />;

    return (
      <Document
        title="Pollenvarsel"
        bodyClass={`home level-${level}`}
        themeColor={themeColor(level)}
        backdrop={<div class="backdrop" aria-hidden="true">{wash}</div>}
      >
        {wash}
        <main>
          {!today ? (
            <>
              <h1 class="title">Varselet tar en pause</h1>
              <p>{NOT_AVAILABLE}</p>
            </>
          ) : noPollenChosen ? (
            <>
              <h1 class="title">Hva nyser du av?</h1>
              <p>
                <a href={routes.settings.href()}>Velg pollentyper</a> for å se varselet.
              </p>
            </>
          ) : (
            <>
              <h1 class="title">{titleFor(level, today.date)}</h1>
              <p class="visually-hidden">
                {LEVELS[level]} pollenspredning i {region.name}, {formatDate(today.date)}.
              </p>
              <ul class="rings" aria-label="Pollentyper">
                {pollen.map((p) => (
                  <li key={p.id} class="ring">
                    <svg viewBox="-22 -22 44 44" aria-hidden="true">
                      {SEGMENTS.map((d, i) => (
                        <path
                          key={i}
                          d={d}
                          class={i < p.distribution ? undefined : "off"}
                          stroke={i < p.distribution ? "var(--tint-ring)" : undefined}
                        />
                      ))}
                    </svg>
                    {p.name}
                    <span class="visually-hidden">: {p.description}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </main>

        <footer class="app-footer">
          <form method="post" action={routes.saveRegion.href()}>
            <label class="place">
              <Icon name="mapPin" size={15} />
              <span class="visually-hidden">Område</span>
              <select id="region" name="region" aria-describedby="region-hint">
                {regions.map((r) => (
                  <option key={r.id} value={r.id} selected={r.id === region.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            {/* Filled in by ENHANCE_REGION, since only then does a choice save itself. */}
            <span id="region-hint" class="visually-hidden" />
            <button type="submit" class="save">
              Lagre
            </button>
          </form>
          <a href={routes.settings.href()} class="round-button">
            <Icon name="gear" size={18} />
            <span class="visually-hidden">Innstillinger</span>
          </a>
        </footer>
        <script innerHTML={unsafeHTML(ENHANCE_REGION)} />
      </Document>
    );
  };
}

const SEGMENTS = ringSegments(18, 30);

/** Status bar colors for a level, for browsers that read theme-color. */
function themeColor(level: number): [string, string] {
  return [hex(LEVEL_HUES[level][0], 7, "light"), hex(LEVEL_HUES[level][0], 6, "dark")];
}

/** The watercolor painting for a level, 0–4. */
function Wash(handle: Handle<{ level: number }>) {
  return () => (
    <div class="wash" aria-hidden="true">
      {washFor(handle.props.level).map((b, i) => (
        <div
          key={i}
          class="blob"
          style={{
            left: `${b.x}%`,
            top: `${b.y}%`,
            "--size": b.size.toFixed(1),
            background: b.color,
            opacity: b.opacity.toFixed(2),
            transform: `translate(-50%, -50%) rotate(${b.turn}deg)`,
          }}
        />
      ))}
    </div>
  );
}

// With JavaScript each switch saves on change, like iOS Settings, and the save
// button is hidden. Without JavaScript the button stays.
const ENHANCE_SETTINGS = `
  document.addEventListener("change", function (event) {
    var input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== "pollen" || !input.form) return;
    fetch(input.form.action, { method: "POST", body: new FormData(input.form), redirect: "manual" });
  });
`;

// The HTML `switch` attribute (Safari 17.4+) is missing from Remix's input types.
// Browsers without it get a CSS-drawn switch; role="switch" tells screen readers in both.
const SWITCH = { switch: true, role: "switch" } as {};

export function SettingsPage(handle: Handle<{ pollen: NaafPollenKey[]; level: number }>) {
  return () => (
    <Document
      title="Innstillinger – Pollenvarsel"
      bodyClass={`grouped level-${handle.props.level}`}
      themeColor={themeColor(handle.props.level)}
      backdrop={
        <div class="backdrop" aria-hidden="true">
          <Wash level={handle.props.level} />
        </div>
      }
    >
      <nav class="nav-bar">
        <a class="round-button" href={routes.home.href()}>
          <Icon name="caretLeft" size={20} />
          <span class="visually-hidden">Tilbake til Pollenvarsel</span>
        </a>
      </nav>
      <main>
        <h1 class="large-title">Innstillinger</h1>
        <form method="post" action={routes.saveSettings.href()}>
          <fieldset class="group">
            <legend class="group-header">Pollentyper</legend>
            <ul class="cells">
              {POLLEN_TYPES.map((type) => (
                <li key={type.id} class="cell">
                  <label>
                    {type.name}
                    <input
                      type="checkbox"
                      {...SWITCH}
                      name="pollen"
                      value={type.id}
                      checked={handle.props.pollen.includes(type.id)}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
          <div class="group save">
            <button type="submit" class="button">
              Lagre
            </button>
          </div>
        </form>
        <form method="post" action={routes.resetSettings.href()} class="group">
          <button type="submit" class="button destructive">
            Tilbakestill til standard
          </button>
          <p class="group-footer">Glemmer valgt område og pollentyper.</p>
        </form>
        <p class="group-footer">
          Pollenvarsel fra <a href="https://www.naaf.no/pollenvarsel">Norges Astma- og Allergiforbund</a> på vegne
          av Helsedirektoratet. Dataene her er foreløpig eksempeldata.
        </p>
      </main>
      <script innerHTML={unsafeHTML(ENHANCE_SETTINGS)} />
    </Document>
  );
}

export function ErrorPage() {
  return () => (
    <Document title="Pollenvarsel">
      <main>
        <h1 class="title">Noe kom på tverke</h1>
        <p>Fikk ikke hentet pollenvarselet akkurat nå. Prøv igjen om litt.</p>
      </main>
    </Document>
  );
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat("nb-NO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
