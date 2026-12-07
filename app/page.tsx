import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { NOT_AVAILABLE, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { routes } from "./routes.ts";

const STYLE = `
  :root { --pad: 1rem; color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.5; }
  * { box-sizing: border-box; }
  body { display: flex; flex-direction: column; min-height: 100vh; min-height: 100dvh; max-width: 40rem; margin: 0 auto; padding: 0 var(--pad); }
  main { flex: 1; padding: var(--pad) 0; }
  main > :first-child { margin-top: 0; }
  main > * { margin: 0 0 var(--pad); }
  h1 { font-size: 1.25rem; line-height: 1.2; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 0.25rem 0.5rem 0.25rem 0; border-bottom: 1px solid #8884; }
  fieldset { margin: 0; padding: var(--pad); border: 1px solid #8884; }
  .muted { opacity: 0.75; }
  .app-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--pad); padding: var(--pad) 0; background: Canvas; border-top: 1px solid #8884; }
  .app-footer form { margin: 0; }
  .icon-link { display: inline-flex; padding: 0.25rem; color: inherit; }
  .js .save { display: none; }
  .visually-hidden { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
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

function Document(handle: Handle<{ title: string; children?: RemixNode }>) {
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
      <body>{handle.props.children}</body>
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
            <select id="region" name="region" aria-describedby="region-hint">
              {regions.map((r) => (
                <option key={r.id} value={r.id} selected={r.id === region.id}>
                  {r.name}
                </option>
              ))}
            </select>{" "}
            {/* Filled in by ENHANCE_REGION, since only then does a choice save itself. */}
            <span id="region-hint" class="visually-hidden" />
            <button type="submit" class="save">
              Lagre
            </button>
          </form>
          <a href={routes.settings.href()} class="icon-link">
            <SettingsIcon />
            <span class="visually-hidden">Innstillinger</span>
          </a>
        </footer>
        <script innerHTML={unsafeHTML(ENHANCE_REGION)} />
      </Document>
    );
  };
}

function SettingsIcon() {
  return () => (
    <svg
      aria-hidden="true"
      focusable="false"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export function SettingsPage(handle: Handle<{ pollen: NaafPollenKey[] }>) {
  return () => (
    <Document title="Innstillinger – Pollenvarsel">
      <main>
        <h1>Innstillinger</h1>
        <form method="post" action={routes.saveSettings.href()}>
          <fieldset>
            <legend>Pollentyper du vil se</legend>
            {POLLEN_TYPES.map((type) => (
              <div key={type.id}>
                <label>
                  <input
                    type="checkbox"
                    name="pollen"
                    value={type.id}
                    checked={handle.props.pollen.includes(type.id)}
                  />{" "}
                  {type.name}
                </label>
              </div>
            ))}
          </fieldset>
          <p>
            <button type="submit">Lagre</button> <a href={routes.home.href()}>Tilbake</a>
          </p>
        </form>
        <p class="muted">
          Pollenvarsel fra <a href="https://www.naaf.no/pollenvarsel">Norges Astma- og Allergiforbund</a> på vegne
          av Helsedirektoratet. Dataene her er foreløpig eksempeldata.
        </p>
      </main>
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
