import { unsafeHTML, type Handle, type RemixNode } from "remix/component";

import { NOT_AVAILABLE, slugify, type Region } from "./naaf.ts";
import type { RegionSource } from "./location.ts";

const STYLE = `
  :root { color-scheme: light dark; font-family: system-ui, sans-serif; line-height: 1.5; }
  body { max-width: 40rem; margin: 0 auto; padding: 1rem; }
  table { border-collapse: collapse; width: 100%; }
  th, td { text-align: left; padding: 0.25rem 0.5rem 0.25rem 0; border-bottom: 1px solid #8884; }
  .muted { opacity: 0.75; }
`;

// Without JavaScript the button stays hidden and the form still works.
const GEOLOCATION_SCRIPT = `
  const button = document.getElementById("geo");
  if (button && "geolocation" in navigator) {
    button.hidden = false;
    button.addEventListener("click", () => {
      button.disabled = true;
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const url = new URL(location.href);
          url.searchParams.set("region", "auto");
          url.searchParams.set("lat", position.coords.latitude.toFixed(2));
          url.searchParams.set("lon", position.coords.longitude.toFixed(2));
          location.href = url.toString();
        },
        () => {
          button.disabled = false;
          button.textContent = "Fikk ikke tilgang til posisjonen";
        },
        { timeout: 10000, maximumAge: 600000 }
      );
    });
  }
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

const SOURCE_TEXT: Record<RegionSource, (name: string) => string> = {
  chosen: (name) => `Du har valgt ${name}.`,
  browser: () => "Basert på posisjonen fra nettleseren din.",
  ip: () => "Basert på omtrentlig posisjon fra IP-adressen din.",
  default: (name) => `Fant ikke posisjonen din, så du ser ${name}.`,
};

export function ForecastPage(
  handle: Handle<{ region: Region; source: RegionSource; regions: { id: string; name: string }[] }>
) {
  return () => {
    const { region, source, regions } = handle.props;
    const selected = source === "chosen" ? region.slug : "auto";

    return (
      <Document title={`Pollenvarsel for ${region.name}`}>
        <main>
          <h1>Pollenvarsel for {region.name}</h1>
          <p class="muted">{SOURCE_TEXT[source](region.name)}</p>

          <form method="get" action="/">
            <label>
              Område{" "}
              <select name="region">
                <option value="auto" selected={selected === "auto"}>
                  Automatisk
                </option>
                {regions.map((r) => {
                  const slug = slugify(r.name);
                  return (
                    <option key={slug} value={slug} selected={selected === slug}>
                      {r.name}
                    </option>
                  );
                })}
              </select>
            </label>{" "}
            <button type="submit">Vis</button>{" "}
            <button type="button" id="geo" hidden>
              Bruk posisjonen min
            </button>
          </form>

          {region.textForecast ? <p>{region.textForecast}</p> : null}

          {region.forecast.length === 0 ? <p>{NOT_AVAILABLE}</p> : null}

          {region.forecast.map((day) => (
            <section key={day.date}>
              <h2>
                {day.label} <span class="muted">({formatDate(day.date)})</span>
              </h2>
              <p>{day.description}</p>
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Spredning</th>
                  </tr>
                </thead>
                <tbody>
                  {day.pollen.map((pollen) => (
                    <tr key={pollen.id}>
                      <td>{pollen.name}</td>
                      <td>{pollen.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </main>
        <script innerHTML={unsafeHTML(GEOLOCATION_SCRIPT)} />
      </Document>
    );
  };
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
