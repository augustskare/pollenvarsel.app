import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { NOT_AVAILABLE, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { Icon } from "./icons.tsx";
import { routes } from "./routes.ts";

const STYLE = `
  :root {
    --pad: 1rem;
    --radius: 10px;
    --muted: color-mix(in srgb, CanvasText 60%, transparent);
    --separator: color-mix(in srgb, CanvasText 15%, transparent);
    --grouped-bg: light-dark(#f2f2f7, #000);
    --cell-bg: light-dark(#fff, #1c1c1e);
    --accent: light-dark(#34c759, #30d158);
    color-scheme: light dark;
    font-family: -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, sans-serif;
    font-size: 1.0625rem;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    accent-color: var(--accent);
  }
  * { box-sizing: border-box; }
  body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; max-width: 40rem; margin: 0 auto; padding: 0 var(--pad); }
  main { flex: 1; padding: var(--pad) 0; }
  main > :first-child { margin-top: 0; }
  main > * { margin: 0 0 var(--pad); }
  h1 { font-size: 1.75rem; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2; }
  a { color: inherit; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 0.5rem 0.5rem 0.5rem 0; border-bottom: 1px solid var(--separator); }
  th { font-size: 0.8125rem; font-weight: 400; color: var(--muted); text-transform: uppercase; letter-spacing: 0.02em; }
  .muted { color: var(--muted); }
  /* Floats over the page: no rule above, content fades out underneath it. */
  .app-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--pad); padding: 1.5rem 0 calc(var(--pad) + env(safe-area-inset-bottom)); background: linear-gradient(to bottom, transparent, Canvas 1.5rem); font-size: 0.875rem; }
  .app-footer form { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
  .select { position: relative; display: inline-flex; align-items: center; }
  .select::after { content: ""; position: absolute; right: 0.125rem; width: 0.375rem; height: 0.375rem; margin-top: -0.25rem; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); pointer-events: none; }
  .select select { appearance: none; field-sizing: content; margin: 0; padding: 0.25rem 1rem 0.25rem 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
  .app-footer button { font: inherit; }
  .icon-link { display: inline-flex; padding: 0.25rem; color: inherit; }
  .js .save { display: none; }
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }

  /* Settings: grouped list, loosely after iOS Settings. */
  html:has(.grouped) { background: var(--grouped-bg); }
  .grouped { background: var(--grouped-bg); }
  .nav-bar { display: flex; align-items: center; min-height: 2.75rem; padding-top: 0.5rem; }
  .round-button { display: inline-flex; align-items: center; justify-content: center; width: 2.25rem; height: 2.25rem; border-radius: 50%; background: var(--cell-bg); color: inherit; }
  .round-button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .large-title { font-size: 2.125rem; font-weight: 700; letter-spacing: 0.01em; margin: 0.25rem 0 1.25rem; }
  .group { margin: 0 0 2rem; padding: 0; border: 0; min-width: 0; }
  .group-header { padding: 0 var(--pad) 0.375rem; font-size: 0.8125rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.02em; }
  .group-footer { padding: 0.375rem var(--pad) 0; font-size: 0.8125rem; color: var(--muted); }
  .group-footer a { color: inherit; }
  .cells { margin: 0; padding: 0; list-style: none; background: var(--cell-bg); border-radius: var(--radius); overflow: hidden; }
  .cell { position: relative; }
  .cell + .cell::before { content: ""; position: absolute; top: 0; left: var(--pad); right: 0; border-top: 0.5px solid var(--separator); }
  .cell label { display: flex; align-items: center; justify-content: space-between; gap: var(--pad); min-height: 2.75rem; padding: 0.375rem var(--pad); cursor: pointer; }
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
  .button { display: block; width: 100%; padding: 0.6875rem var(--pad); border: 0; border-radius: var(--radius); background: var(--cell-bg); color: var(--accent); font: inherit; text-align: center; cursor: pointer; }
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

function Document(handle: Handle<{ title: string; bodyClass?: string; children?: RemixNode }>) {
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
      <body class={handle.props.bodyClass}>{handle.props.children}</body>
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

    return (
      <Document title="Pollenvarsel">
        <main>
          <h1>Pollenvarsel</h1>

          {!today ? (
            <p>{NOT_AVAILABLE}</p>
          ) : noPollenChosen ? (
            <p>
              Du har ikke valgt noen pollentyper. <a href={routes.settings.href()}>Velg pollentyper</a>.
            </p>
          ) : (
            <>
              <p>{today.description}</p>
              <table>
                <caption class="visually-hidden">
                  I dag i {region.name}, {formatDate(today.date)}
                </caption>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Spredning</th>
                  </tr>
                </thead>
                <tbody>
                  {today.pollen.map((pollen) => (
                    <tr key={pollen.id}>
                      <td>{pollen.name}</td>
                      <td>{pollen.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </main>

        <footer class="app-footer">
          <form method="post" action={routes.saveRegion.href()}>
            <label for="region" class="visually-hidden">
              Område
            </label>
            <span class="select">
              <select id="region" name="region" aria-describedby="region-hint">
                {regions.map((r) => (
                  <option key={r.id} value={r.id} selected={r.id === region.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </span>
            {/* Filled in by ENHANCE_REGION, since only then does a choice save itself. */}
            <span id="region-hint" class="visually-hidden" />
            <button type="submit" class="save">
              Lagre
            </button>
          </form>
          <a href={routes.settings.href()} class="icon-link">
            <Icon name="gear" size={20} />
            <span class="visually-hidden">Innstillinger</span>
          </a>
        </footer>
        <script innerHTML={unsafeHTML(ENHANCE_REGION)} />
      </Document>
    );
  };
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
        <h1>Pollenvarsel</h1>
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
