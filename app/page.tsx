import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { LEVELS, NOT_AVAILABLE, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { levelOf, POLLEN_COLOR, ringSegments, titleFor, washFor } from "./look.ts";
import { Icon } from "./icons.tsx";
import { routes } from "./routes.ts";

const STYLE = `
  :root {
    --pad: 1.25rem;
    --radius: 10px;
    --muted: color-mix(in srgb, CanvasText 60%, transparent);
    --separator: color-mix(in srgb, CanvasText 15%, transparent);
    --grouped-bg: light-dark(#f2f2f7, #000);
    --cell-bg: light-dark(#fff, #1c1c1e);
    --accent: light-dark(#34c759, #30d158);
    --paper: light-dark(#f6f1e7, #1c1a17);
    --ink: light-dark(#2b2620, #f1ece2);
    --page: light-dark(#e9e5dc, #0d0c0b);
    --chip: light-dark(rgb(255 255 255 / 65%), rgb(255 255 255 / 12%));
    --glass: light-dark(rgb(255 255 255 / 60%), rgb(0 0 0 / 35%));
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
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
  .js .save { display: none; }

  /* The app lives in one frame. On a phone it is the whole screen; on a
     bigger screen it is a phone-sized card in the middle, and the day's
     colors glow out around it. */
  body { min-height: 100vh; min-height: 100dvh; background: var(--paper); color: var(--ink); }
  .stage { position: relative; min-height: 100vh; min-height: 100dvh; }
  .app { position: relative; isolation: isolate; display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; padding: 0 var(--pad); background: var(--paper); overflow: hidden; }
  .bleed { display: none; }
  @media (min-width: 36rem) and (min-height: 40rem) {
    body { display: grid; place-items: center; padding: 2rem; background: var(--page); overflow: hidden; }
    .stage { width: 26rem; height: min(56rem, calc(100dvh - 4rem)); min-height: 0; }
    .app { height: 100%; min-height: 0; border-radius: 2.25rem; overflow-y: auto; box-shadow: 0 0 0 1px rgb(0 0 0 / 6%), 0 30px 80px -20px rgb(0 0 0 / 25%); }
    .bleed { display: block; position: absolute; inset: 0; z-index: -1; transform: scale(1.6); filter: blur(70px); opacity: 0.6; }
  }

  /* Watercolor: soft blobs of each pollen's color, multiplied onto paper. */
  .wash { position: absolute; inset: 0; z-index: -1; filter: blur(42px) saturate(1.1); pointer-events: none; }
  .blob { position: absolute; aspect-ratio: 1; border-radius: 45% 55% 60% 40% / 50% 40% 60% 50%; mix-blend-mode: multiply; }
  @media (prefers-color-scheme: dark) { .blob { mix-blend-mode: screen; filter: brightness(0.8); } }

  main { flex: 1; display: flex; flex-direction: column; padding-top: calc(4.5rem + env(safe-area-inset-top)); }
  main > p { margin: 1rem 0 0; }
  .title { margin: 0; max-width: 14ch; font-family: ui-serif, "New York", Georgia, "Times New Roman", serif; font-size: clamp(2.75rem, 13vw, 3.75rem); font-weight: 400; letter-spacing: -0.02em; line-height: 1.02; text-wrap: balance; }

  /* Each pollen type: a ring in four parts, one per level step. */
  .rings { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem 0.5rem; margin: auto 0 0; padding: 1rem 0.5rem; list-style: none; border-radius: 1.5rem; background: var(--glass); -webkit-backdrop-filter: blur(20px) saturate(1.2); backdrop-filter: blur(20px) saturate(1.2); }
  .ring { display: flex; flex-direction: column; align-items: center; gap: 0.375rem; text-align: center; font-size: 0.8125rem; line-height: 1.25; }
  .ring svg { width: 2.75rem; height: 2.75rem; overflow: visible; }
  .ring path { fill: none; stroke-width: 4.5; stroke-linecap: round; }
  .ring .off { stroke: color-mix(in srgb, currentColor 14%, transparent); }
  .ring .level { display: block; color: var(--muted); }

  /* Footer: where you are and the way to settings. */
  .app-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.25rem 0 calc(var(--pad) + env(safe-area-inset-bottom)); font-size: 0.9375rem; }
  .app-footer form { display: flex; align-items: center; gap: 0.5rem; margin: 0; min-width: 0; }
  .place { position: relative; display: inline-flex; align-items: center; gap: 0.375rem; min-width: 0; padding: 0.5rem 0.875rem 0.5rem 0.75rem; border-radius: 999px; background: var(--chip); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); cursor: pointer; }
  .place svg { flex: none; }
  .place select { appearance: none; field-sizing: content; min-width: 0; max-width: 16rem; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 500; text-overflow: ellipsis; cursor: pointer; }
  .place select:focus { outline: none; }
  .place:focus-within { outline: 2px solid currentColor; outline-offset: 2px; }
  .place option { color: CanvasText; background: Canvas; }
  .app-footer .save { font: inherit; }
  .round-button { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 2.5rem; height: 2.5rem; border-radius: 50%; background: var(--chip); color: inherit; -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
  .round-button:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

  /* Settings: grouped list, loosely after iOS Settings. */
  .grouped .app { background: var(--grouped-bg); color: CanvasText; }
  .grouped { --page: light-dark(#e3e3e8, #000); }
  body.grouped { background: var(--grouped-bg); }
  @media (min-width: 36rem) and (min-height: 40rem) { body.grouped { background: var(--page); } }
  .grouped main { padding-top: 0; }
  .nav-bar { display: flex; align-items: center; min-height: 2.75rem; padding-top: calc(0.75rem + env(safe-area-inset-top)); }
  .grouped .round-button { width: 2.25rem; height: 2.25rem; background: var(--cell-bg); }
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
    .cell input[switch] { appearance: none; position: relative; width: 3.1875rem; height: 1.9375rem; border-radius: 1rem; background: color-mix(in srgb, CanvasText 16%, transparent); transition: background-color 0.2s; cursor: pointer; }
    .cell input[switch]::before { content: ""; position: absolute; top: 2px; left: 2px; width: 1.6875rem; height: 1.6875rem; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px #0003; transition: transform 0.2s; }
    .cell input[switch]:checked { background: var(--accent); }
    .cell input[switch]:checked::before { transform: translateX(1.25rem); }
    .cell input[switch]:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  }
  .button.destructive { color: light-dark(#ff3b30, #ff453a); }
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
  handle: Handle<{ title: string; bodyClass?: string; backdrop?: RemixNode; children?: RemixNode }>
) {
  return () => (
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{handle.props.title}</title>
        <meta name="description" content="Daglig pollenvarsel for hele Norge" />
        <script innerHTML={unsafeHTML(ENHANCE_HEAD)} />
        <style innerHTML={unsafeHTML(STYLE)} />
      </head>
      <body class={handle.props.bodyClass}>
        <div class="stage">
          {handle.props.backdrop}
          <div class="app">{handle.props.children}</div>
        </div>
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
    const blobs = washFor(pollen);
    const wash = (
      <div class="wash" aria-hidden="true">
        {blobs.map((b, i) => (
          <div
            key={i}
            class="blob"
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              width: `${b.size * 1.6}%`,
              background: b.color,
              opacity: b.opacity,
              transform: `translate(-50%, -50%) rotate(${b.turn}deg)`,
            }}
          />
        ))}
      </div>
    );

    return (
      <Document title="Pollenvarsel" bodyClass={`home level-${level}`} backdrop={<div class="bleed">{wash}</div>}>
        {wash}
        <main>
          {!today ? (
            <>
              <h1 class="title">Varselet tar en pause.</h1>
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
                          stroke={i < p.distribution ? POLLEN_COLOR[p.id] : undefined}
                        />
                      ))}
                    </svg>
                    <span>
                      {p.name}
                      <span class="level">{p.description}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </main>

        <footer class="app-footer">
          <form method="post" action={routes.saveRegion.href()}>
            <label class="place">
              <Icon name="mapPin" size={18} />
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
            <Icon name="gear" size={20} />
            <span class="visually-hidden">Innstillinger</span>
          </a>
        </footer>
        <script innerHTML={unsafeHTML(ENHANCE_REGION)} />
      </Document>
    );
  };
}

const SEGMENTS = ringSegments();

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

export function SettingsPage(handle: Handle<{ pollen: NaafPollenKey[] }>) {
  return () => (
    <Document title="Innstillinger – Pollenvarsel" bodyClass="grouped">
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
        <h1 class="title">Noe kom på tverke.</h1>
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
