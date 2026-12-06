import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { NOT_AVAILABLE, POLLEN_TYPES, type Day, type NaafPollenKey, type Region } from "./naaf.ts";
import { routes } from "./routes.ts";

const STYLE = `
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.5; }
  body { max-width: 40rem; margin: 0 auto; padding: 1rem; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 0.25rem 0.5rem 0.25rem 0; border-bottom: 1px solid #8884; }
  .muted { opacity: 0.75; }
`;

function Document(handle: Handle<{ title: string; children?: RemixNode }>) {
  return () => (
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{handle.props.title}</title>
        <meta name="description" content="Daglig pollenvarsel for hele Norge" />
        <style innerHTML={unsafeHTML(STYLE)} />
      </head>
      <body>
        {handle.props.children}
        <footer>
          <p class="muted">
            Pollenvarsel fra <a href="https://www.naaf.no/pollenvarsel">Norges Astma- og Allergiforbund</a> på
            vegne av Helsedirektoratet. Dataene her er foreløpig eksempeldata.
          </p>
        </footer>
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

    return (
      <Document title="Pollenvarsel">
        <main>
          <h1>Pollenvarsel</h1>

          {today ? (
            <section>
              <h2>
                I dag i {region.name} <span class="muted">({formatDate(today.date)})</span>
              </h2>
              {noPollenChosen ? (
                <p>
                  Du har ikke valgt noen pollentyper. <a href={routes.settings.href()}>Velg pollentyper</a>.
                </p>
              ) : (
                <>
                  <p>{today.description}</p>
                  <table>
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
            </section>
          ) : (
            <p>{NOT_AVAILABLE}</p>
          )}

          <form method="post" action={routes.saveRegion.href()}>
            <label>
              Område{" "}
              <select name="region">
                {regions.map((r) => (
                  <option key={r.id} value={r.id} selected={r.id === region.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>{" "}
            <button type="submit">Lagre</button>
          </form>

          <p>
            <a href={routes.settings.href()}>Innstillinger</a>
          </p>
        </main>
      </Document>
    );
  };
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
